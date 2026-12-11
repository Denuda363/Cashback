import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Receipt,
  Calculator,
  CheckCircle2,
  AlertCircle,
  Search,
  UserCheck,
  UserPlus,
  Wallet,
  ChevronDown,
  Layers,
  Plus,
  Copy,
  Trash2,
  RefreshCw,
  ArrowDownToLine,
  Shuffle,
  FileText,
} from 'lucide-react';
import {
  CashbackSettings,
  ClaimStatus,
  CustomerMaster,
  Invoice,
  PayoutMethod,
  CustomerBenefitType,
} from '../types/cashback';
import { calculateCashback, formatRupiah } from '../utils/cashbackCalculator';
import {
  getNextCustomerCode,
  getTodayLocalYmd,
  isValidRealPhone,
  normalizeCustomerName,
  normalizePhone,
} from '../utils/storage';

interface InvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (invoiceData: Omit<Invoice, 'id' | 'createdAt'>, invoiceId?: string) => void;
  onSaveBatch?: (invoicesData: Array<Omit<Invoice, 'id' | 'createdAt'>>) => Promise<void> | void;
  editingInvoice?: Invoice | null;
  settings: CashbackSettings;
  existingInvoices: Invoice[];
  masterCustomers: CustomerMaster[];
  onQuickAddMasterCustomer?: (customer: Omit<CustomerMaster, 'id'>) => void;
}

type EntryMode = 'single' | 'batch';

interface BatchInvoiceRow {
  rowId: string;
  invoiceNumber: string;
  date: string;
  selectedMasterCustomer: CustomerMaster | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  category: string;
  itemsDescription: string;
  purchaseAmount: number;
  purchaseAmountInput: string;
  isCustomRate: boolean;
  customRate: number;
  benefitType: CustomerBenefitType;
  claimStatus: ClaimStatus;
  disbursedDate: string;
  notes: string;
}

function generateSequentialInvoiceNumber(
  dateStr: string,
  takenNumbers: Set<string>,
  seedSeq = 1
): string {
  const cleanDate = (dateStr || getTodayLocalYmd()).replace(/-/g, '');
  let seq = Math.max(1, seedSeq);
  while (seq < 10000) {
    const candidate = `INV-${cleanDate}-${String(seq).padStart(3, '0')}`;
    if (!takenNumbers.has(candidate.toUpperCase())) {
      takenNumbers.add(candidate.toUpperCase());
      return candidate;
    }
    seq += 1;
  }
  const fallback = `INV-${cleanDate}-${String(Math.floor(100 + Math.random() * 900))}`;
  takenNumbers.add(fallback.toUpperCase());
  return fallback;
}

const inputBaseClass =
  'w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 transition-colors';

const batchInputClass =
  'w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 transition-colors';

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  isOpen,
  onClose,
  onSave,
  onSaveBatch,
  editingInvoice,
  settings,
  existingInvoices,
  masterCustomers,
  onQuickAddMasterCustomer,
}) => {
  const [entryMode, setEntryMode] = useState<EntryMode>('single');

  // Single-mode states
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [date, setDate] = useState('');
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);
  const [selectedMasterCustomer, setSelectedMasterCustomer] = useState<CustomerMaster | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [category, setCategory] = useState('Elektronik & Gadget');
  const [itemsDescription, setItemsDescription] = useState('');
  const [purchaseAmount, setPurchaseAmount] = useState<number>(0);
  const [purchaseAmountInput, setPurchaseAmountInput] = useState<string>('');

  const [isCustomRate, setIsCustomRate] = useState(false);
  const [customRate, setCustomRate] = useState<number>(settings.flatPercentage);

  const [claimStatus, setClaimStatus] = useState<ClaimStatus>('pending');
  const payoutMethod: PayoutMethod = 'tunai';
  const [disbursedDate, setDisbursedDate] = useState('');
  const [notes, setNotes] = useState('');
  const [benefitType, setBenefitType] = useState<CustomerBenefitType>('cashback_parcel');
  const [getParcel, setGetParcel] = useState<boolean>(true);

  const [isQuickAddingCustomer, setIsQuickAddingCustomer] = useState(false);
  const [quickCustomerCity, setQuickCustomerCity] = useState('');

  // Batch-mode states
  const [batchDefaultDate, setBatchDefaultDate] = useState<string>(() => getTodayLocalYmd());
  const [batchDefaultBenefit, setBatchDefaultBenefit] =
    useState<CustomerBenefitType>('cashback_parcel');
  const [batchDefaultStatus, setBatchDefaultStatus] = useState<ClaimStatus>('pending');
  const [batchDefaultCustomer, setBatchDefaultCustomer] = useState<CustomerMaster | null>(null);
  const [batchCustSearch, setBatchCustSearch] = useState('');
  const [isBatchCustDropdownOpen, setIsBatchCustDropdownOpen] = useState(false);
  const [batchRows, setBatchRows] = useState<BatchInvoiceRow[]>([]);
  const [activeRowSearchId, setActiveRowSearchId] = useState<string | null>(null);
  const [showBatchNotesColumn, setShowBatchNotesColumn] = useState(false);
  const [isSavingBatch, setIsSavingBatch] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const batchDefaultCustRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSearchDropdownOpen(false);
      }
      if (
        batchDefaultCustRef.current &&
        !batchDefaultCustRef.current.contains(event.target as Node)
      ) {
        setIsBatchCustDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filterCustomersByQuery = (qRaw: string, maxItems = 10) => {
    if (!qRaw.trim()) {
      return masterCustomers.slice(0, maxItems);
    }
    const q = qRaw.toLowerCase().trim();
    return masterCustomers
      .filter((c) => {
        const matchName = c.name.toLowerCase().includes(q);
        const matchPhone = c.phone.toLowerCase().includes(q);
        const matchCode = c.customerCode.toLowerCase().includes(q);
        const matchCity = c.city?.toLowerCase().includes(q);
        const matchBank =
          c.bankName?.toLowerCase().includes(q) || c.bankAccountNumber?.includes(q);
        return matchName || matchPhone || matchCode || matchCity || matchBank;
      })
      .slice(0, maxItems);
  };

  const searchResults = useMemo(
    () => filterCustomersByQuery(customerSearchQuery, 10),
    [customerSearchQuery, masterCustomers]
  );

  const batchDefaultCustResults = useMemo(
    () => filterCustomersByQuery(batchCustSearch, 8),
    [batchCustSearch, masterCustomers]
  );

  const generateInvoiceNumber = () => {
    const now = new Date();
    const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const randomPart = String(Math.floor(100 + Math.random() * 900));
    return `INV-${datePart}-${randomPart}`;
  };

  const createEmptyBatchRows = (
    count: number,
    baseDate: string,
    defaultCust: CustomerMaster | null,
    defaultBenefit: CustomerBenefitType,
    defaultStatus: ClaimStatus,
    currentRows: BatchInvoiceRow[]
  ): BatchInvoiceRow[] => {
    const taken = new Set<string>(
      existingInvoices.map((inv) => (inv.invoiceNumber || '').trim().toUpperCase())
    );
    currentRows.forEach((r) => {
      if (r.invoiceNumber.trim()) {
        taken.add(r.invoiceNumber.trim().toUpperCase());
      }
    });

    const created: BatchInvoiceRow[] = [];
    for (let i = 0; i < count; i++) {
      const invNo = generateSequentialInvoiceNumber(
        baseDate,
        taken,
        currentRows.length + i + 1
      );
      created.push({
        rowId: `row-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        invoiceNumber: invNo,
        date: baseDate,
        selectedMasterCustomer: defaultCust,
        customerName: defaultCust?.name || '',
        customerPhone: defaultCust?.phone || '',
        customerEmail: defaultCust?.email || '',
        category: 'Elektronik & Gadget',
        itemsDescription: '',
        purchaseAmount: 0,
        purchaseAmountInput: '',
        isCustomRate: false,
        customRate: settings.flatPercentage,
        benefitType: defaultBenefit,
        claimStatus: defaultStatus,
        disbursedDate: defaultStatus === 'disbursed' ? baseDate : '',
        notes: '',
      });
    }
    return created;
  };

  const initializedSessionRef = useRef<string>('');

  useEffect(() => {
    if (!isOpen) {
      initializedSessionRef.current = '';
      return;
    }
    const sessionKey = editingInvoice ? `edit:${editingInvoice.id}` : 'new';
    if (initializedSessionRef.current === sessionKey) {
      return;
    }
    initializedSessionRef.current = sessionKey;

    const today = getTodayLocalYmd();

    if (editingInvoice) {
      setEntryMode('single');
      setInvoiceNumber(editingInvoice.invoiceNumber);
      setDate(editingInvoice.date);
      setCustomerName(editingInvoice.customerName);
      setCustomerPhone(editingInvoice.customerPhone);
      setCustomerEmail(editingInvoice.customerEmail || '');
      setCategory(editingInvoice.category);
      setItemsDescription(editingInvoice.itemsDescription || '');
      setPurchaseAmount(editingInvoice.purchaseAmount);
      setPurchaseAmountInput(String(editingInvoice.purchaseAmount));
      setClaimStatus(editingInvoice.claimStatus);
      setDisbursedDate(editingInvoice.disbursedDate || '');
      setNotes(editingInvoice.notes || '');
      const resolvedEditBenefit: CustomerBenefitType =
        editingInvoice.benefitType ||
        (editingInvoice.getParcel === false
          ? 'cashback_only'
          : editingInvoice.cashbackAmount > 0
            ? 'cashback_parcel'
            : 'parcel_only');
      setBenefitType(resolvedEditBenefit);
      setGetParcel(
        resolvedEditBenefit === 'cashback_parcel' || resolvedEditBenefit === 'parcel_only'
      );

      const cleanEditName = normalizeCustomerName(editingInvoice.customerName);
      const editNormPhone = isValidRealPhone(editingInvoice.customerPhone)
        ? normalizePhone(editingInvoice.customerPhone)
        : '';
      const matched =
        masterCustomers.find((c) => normalizeCustomerName(c.name) === cleanEditName) ||
        (editNormPhone
          ? masterCustomers.find(
              (c) => isValidRealPhone(c.phone) && normalizePhone(c.phone) === editNormPhone
            )
          : undefined);
      setSelectedMasterCustomer(matched || null);
      setCustomerSearchQuery('');

      const normalCalc = calculateCashback(editingInvoice.purchaseAmount, settings);
      if (
        editingInvoice.cashbackPercentage > 0 &&
        Math.abs(normalCalc.effectivePercentage - editingInvoice.cashbackPercentage) > 0.01
      ) {
        setIsCustomRate(true);
        setCustomRate(editingInvoice.cashbackPercentage);
      } else {
        setIsCustomRate(false);
        setCustomRate(settings.flatPercentage);
      }
    } else {
      setEntryMode('single');
      setInvoiceNumber(generateInvoiceNumber());
      setDate(today);
      setSelectedMasterCustomer(null);
      setCustomerSearchQuery('');
      setCustomerName('');
      setCustomerPhone('');
      setCustomerEmail('');
      setCategory('Elektronik & Gadget');
      setItemsDescription('');
      setPurchaseAmount(0);
      setPurchaseAmountInput('');
      setIsCustomRate(false);
      setCustomRate(settings.flatPercentage);
      setClaimStatus('pending');
      setDisbursedDate('');
      setNotes('');
      setBenefitType('cashback_parcel');
      setGetParcel(true);

      setBatchDefaultDate(today);
      setBatchDefaultBenefit('cashback_parcel');
      setBatchDefaultStatus('pending');
      setBatchDefaultCustomer(null);
      setBatchCustSearch('');
      setIsBatchCustDropdownOpen(false);
      setActiveRowSearchId(null);
      setShowBatchNotesColumn(false);
      setBatchRows(
        createEmptyBatchRows(3, today, null, 'cashback_parcel', 'pending', [])
      );
    }
    setIsQuickAddingCustomer(false);
    setQuickCustomerCity('');
    setIsSearchDropdownOpen(false);
    setIsSavingBatch(false);
    setError(null);
  }, [editingInvoice, isOpen, settings, masterCustomers]);

  const handleSelectCustomer = (customer: CustomerMaster) => {
    setSelectedMasterCustomer(customer);
    setCustomerName(customer.name);
    setCustomerPhone(customer.phone);
    if (customer.email) setCustomerEmail(customer.email);
    setCustomerSearchQuery('');
    setIsSearchDropdownOpen(false);
  };

  const handleClearSelectedCustomer = () => {
    setSelectedMasterCustomer(null);
    setCustomerSearchQuery('');
    setIsSearchDropdownOpen(true);
  };

  const handleQuickSaveNewCustomer = () => {
    if (!customerSearchQuery.trim()) {
      setError('Masukkan nama konsumen yang ingin didaftarkan.');
      return;
    }
    const newCustomerCode = getNextCustomerCode(masterCustomers);
    const newCust: Omit<CustomerMaster, 'id'> = {
      customerCode: newCustomerCode,
      name: customerSearchQuery.trim().replace(/\s+/g, ' '),
      phone: customerPhone.trim() || '-',
      email: customerEmail.trim() || undefined,
      city: quickCustomerCity.trim() || undefined,
      joinedDate: getTodayLocalYmd(),
      createdAt: new Date().toISOString(),
      isActive: true,
      preferredPayoutMethod: payoutMethod,
    };

    if (onQuickAddMasterCustomer) {
      onQuickAddMasterCustomer(newCust);
    }

    setCustomerName(newCust.name);
    setSelectedMasterCustomer({ ...newCust, id: `cust-${Date.now()}` });
    setIsQuickAddingCustomer(false);
    setIsSearchDropdownOpen(false);
  };

  const calculation = useMemo(() => {
    return calculateCashback(
      purchaseAmount,
      settings,
      isCustomRate ? customRate : undefined
    );
  }, [purchaseAmount, settings, isCustomRate, customRate]);

  const isRowUntouched = (row: BatchInvoiceRow) =>
    !row.customerName.trim() &&
    !row.customerPhone.trim() &&
    !row.itemsDescription.trim() &&
    !row.notes.trim() &&
    row.purchaseAmount <= 0;

  const batchSummary = useMemo(() => {
    let filledCount = 0;
    let totalPurchase = 0;
    let totalCashback = 0;
    let parcelCount = 0;

    for (const row of batchRows) {
      if (isRowUntouched(row)) continue;
      filledCount += 1;
      totalPurchase += row.purchaseAmount;
      const calc = calculateCashback(
        row.purchaseAmount,
        settings,
        row.isCustomRate ? row.customRate : undefined
      );
      const cb = row.benefitType === 'parcel_only' ? 0 : calc.cashbackAmount;
      totalCashback += cb;
      if (row.benefitType === 'cashback_parcel' || row.benefitType === 'parcel_only') {
        parcelCount += 1;
      }
    }

    return {
      totalRows: batchRows.length,
      filledCount,
      totalPurchase,
      totalCashback,
      parcelCount,
    };
  }, [batchRows, settings]);

  if (!isOpen) return null;

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value.replace(/\D/g, '');
    const num = Number(rawVal) || 0;
    setPurchaseAmount(num);
    setPurchaseAmountInput(rawVal);
  };

  const handleSelectBenefitType = (nextType: CustomerBenefitType) => {
    setBenefitType(nextType);
    setGetParcel(nextType === 'cashback_parcel' || nextType === 'parcel_only');
  };

  const effectiveCashbackAmount = benefitType === 'parcel_only' ? 0 : calculation.cashbackAmount;
  const effectiveCashbackPercentage =
    benefitType === 'parcel_only' ? 0 : calculation.effectivePercentage;

  const handleSingleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!invoiceNumber.trim()) {
      setError('Nomor faktur tidak boleh kosong.');
      return;
    }
    if (!customerName.trim()) {
      setError('Pilih atau ketik nama konsumen terlebih dahulu.');
      return;
    }
    if (!customerPhone.trim()) {
      setError('Nomor WhatsApp / telepon wajib diisi untuk verifikasi klaim.');
      return;
    }
    if (purchaseAmount <= 0) {
      setError('Nilai total belanja harus lebih besar dari Rp 0.');
      return;
    }

    const payload = {
      invoiceNumber: invoiceNumber.trim(),
      date,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: customerEmail.trim() || undefined,
      category,
      itemsDescription: itemsDescription.trim() || undefined,
      purchaseAmount,
      cashbackPercentage: effectiveCashbackPercentage,
      cashbackAmount: effectiveCashbackAmount,
      claimStatus,
      payoutMethod,
      disbursedDate: claimStatus === 'disbursed' ? disbursedDate || date : undefined,
      notes: notes.trim() || undefined,
      getParcel,
      benefitType,
    };

    onSave(payload, editingInvoice ? editingInvoice.id : undefined);
    onClose();
  };

  const updateBatchRow = (rowId: string, updater: (prev: BatchInvoiceRow) => BatchInvoiceRow) => {
    setBatchRows((prev) => prev.map((r) => (r.rowId === rowId ? updater(r) : r)));
  };

  const handleAddBatchRows = (count: number) => {
    setBatchRows((prev) => [
      ...prev,
      ...createEmptyBatchRows(
        count,
        batchDefaultDate,
        batchDefaultCustomer,
        batchDefaultBenefit,
        batchDefaultStatus,
        prev
      ),
    ]);
  };

  const handleDuplicateBatchRow = (row: BatchInvoiceRow) => {
    const taken = new Set<string>(
      existingInvoices.map((inv) => (inv.invoiceNumber || '').trim().toUpperCase())
    );
    batchRows.forEach((r) => {
      if (r.invoiceNumber.trim()) taken.add(r.invoiceNumber.trim().toUpperCase());
    });
    const nextInvNo = generateSequentialInvoiceNumber(
      row.date || batchDefaultDate,
      taken,
      batchRows.length + 1
    );
    const copyRow: BatchInvoiceRow = {
      ...row,
      rowId: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      invoiceNumber: nextInvNo,
    };
    setBatchRows((prev) => {
      const idx = prev.findIndex((r) => r.rowId === row.rowId);
      if (idx === -1) return [...prev, copyRow];
      return [...prev.slice(0, idx + 1), copyRow, ...prev.slice(idx + 1)];
    });
  };

  const handleRemoveBatchRow = (rowId: string) => {
    setBatchRows((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((r) => r.rowId !== rowId);
    });
  };

  const handleCopyCustomerFromAbove = (rowIndex: number) => {
    if (rowIndex <= 0) return;
    const prevRow = batchRows[rowIndex - 1];
    const targetRow = batchRows[rowIndex];
    if (!prevRow || !targetRow) return;
    updateBatchRow(targetRow.rowId, (r) => ({
      ...r,
      selectedMasterCustomer: prevRow.selectedMasterCustomer,
      customerName: prevRow.customerName,
      customerPhone: prevRow.customerPhone,
      customerEmail: prevRow.customerEmail,
    }));
  };

  const handleApplyBatchDefaultsToAll = () => {
    setBatchRows((prev) =>
      prev.map((r) => ({
        ...r,
        date: batchDefaultDate,
        benefitType: batchDefaultBenefit,
        claimStatus: batchDefaultStatus,
        disbursedDate:
          batchDefaultStatus === 'disbursed' ? r.disbursedDate || batchDefaultDate : '',
        ...(batchDefaultCustomer
          ? {
              selectedMasterCustomer: batchDefaultCustomer,
              customerName: batchDefaultCustomer.name,
              customerPhone: batchDefaultCustomer.phone,
              customerEmail: batchDefaultCustomer.email || '',
            }
          : {}),
      }))
    );
  };

  const handleClearBlankBatchRows = () => {
    setBatchRows((prev) => {
      const nonEmpty = prev.filter((r) => !isRowUntouched(r));
      return nonEmpty.length > 0 ? nonEmpty : prev.slice(0, 1);
    });
  };

  const handleBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const activeRows = batchRows.filter((r) => !isRowUntouched(r));
    if (activeRows.length === 0) {
      setError('Isi minimal 1 baris faktur (nama konsumen, kontak, dan total belanja).');
      return;
    }

    const seenNumbers = new Map<string, number>();
    const payloads: Array<Omit<Invoice, 'id' | 'createdAt'>> = [];

    for (let idx = 0; idx < batchRows.length; idx++) {
      const r = batchRows[idx];
      if (isRowUntouched(r)) continue;
      const rowNum = idx + 1;

      if (!r.invoiceNumber.trim()) {
        setError(`Baris #${rowNum}: Nomor faktur tidak boleh kosong.`);
        return;
      }
      const upperNo = r.invoiceNumber.trim().toUpperCase();
      if (seenNumbers.has(upperNo)) {
        setError(
          `Nomor faktur "${r.invoiceNumber.trim()}" duplikat pada Baris #${seenNumbers.get(upperNo)} dan Baris #${rowNum}.`
        );
        return;
      }
      seenNumbers.set(upperNo, rowNum);

      if (!r.date) {
        setError(`Baris #${rowNum}: Tanggal faktur wajib diisi.`);
        return;
      }
      if (!r.customerName.trim()) {
        setError(`Baris #${rowNum}: Nama konsumen wajib diisi.`);
        return;
      }
      if (!r.customerPhone.trim()) {
        setError(`Baris #${rowNum}: Nomor WhatsApp / HP wajib diisi.`);
        return;
      }
      if (r.purchaseAmount <= 0) {
        setError(`Baris #${rowNum}: Nilai total belanja harus lebih besar dari Rp 0.`);
        return;
      }

      const calc = calculateCashback(
        r.purchaseAmount,
        settings,
        r.isCustomRate ? r.customRate : undefined
      );
      const rowCashbackAmount = r.benefitType === 'parcel_only' ? 0 : calc.cashbackAmount;
      const rowCashbackPct = r.benefitType === 'parcel_only' ? 0 : calc.effectivePercentage;
      const rowGetParcel =
        r.benefitType === 'cashback_parcel' || r.benefitType === 'parcel_only';

      payloads.push({
        invoiceNumber: r.invoiceNumber.trim(),
        date: r.date,
        customerName: r.customerName.trim(),
        customerPhone: r.customerPhone.trim(),
        customerEmail: r.customerEmail.trim() || undefined,
        category: r.category,
        itemsDescription: r.itemsDescription.trim() || undefined,
        purchaseAmount: r.purchaseAmount,
        cashbackPercentage: rowCashbackPct,
        cashbackAmount: rowCashbackAmount,
        claimStatus: r.claimStatus,
        payoutMethod,
        disbursedDate:
          r.claimStatus === 'disbursed' ? r.disbursedDate || r.date : undefined,
        notes: r.notes.trim() || undefined,
        getParcel: rowGetParcel,
        benefitType: r.benefitType,
      });
    }

    setIsSavingBatch(true);
    try {
      if (onSaveBatch) {
        await onSaveBatch(payloads);
      } else {
        for (const p of payloads) {
          onSave(p);
        }
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan banyak faktur sekaligus.'
      );
    } finally {
      setIsSavingBatch(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
      <div
        className={`bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-h-[94vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 transition-all ${
          entryMode === 'batch' && !editingInvoice ? 'max-w-6xl' : 'max-w-2xl'
        }`}
      >
        {/* Modal Header */}
        <div className="px-4 py-3.5 sm:px-6 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0">
              {entryMode === 'batch' && !editingInvoice ? (
                <Layers className="w-4 h-4" />
              ) : (
                <Receipt className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">
                {editingInvoice
                  ? 'Edit Faktur Pembelian'
                  : entryMode === 'batch'
                    ? 'Input Banyak Faktur Sekaligus'
                    : 'Input Faktur Baru'}
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                {entryMode === 'batch' && !editingInvoice
                  ? 'Entri banyak transaksi sekaligus dengan kalkulasi cashback otomatis'
                  : 'Lengkapi identitas faktur, data konsumen, dan nominal transaksi'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!editingInvoice && (
              <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setEntryMode('single');
                    setError(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    entryMode === 'single'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>1 Faktur</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEntryMode('batch');
                    setError(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    entryMode === 'batch'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Banyak Faktur</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
              aria-label="Tutup modal faktur"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ===============================================================
         * MODE A: SINGLE INVOICE INPUT / EDIT
         * =============================================================== */}
        {(entryMode === 'single' || Boolean(editingInvoice)) && (
          <form onSubmit={handleSingleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1 text-xs bg-slate-50/40">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Section 1: Identitas Faktur */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    1. Identitas Faktur
                  </h3>
                  <span className="text-[11px] text-slate-400">Wajib diisi (*)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-700">
                        Nomor Faktur *
                      </label>
                      <button
                        type="button"
                        onClick={() => setInvoiceNumber(generateInvoiceNumber())}
                        className="text-[11px] text-emerald-700 hover:text-emerald-800 font-semibold inline-flex items-center gap-1"
                      >
                        <Shuffle className="w-3 h-3" />
                        <span>Acak Nomor</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                      placeholder="Contoh: INV-20261104-001"
                      className={`${inputBaseClass} font-mono font-semibold`}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Tanggal Faktur *
                    </label>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className={`${inputBaseClass} font-mono`}
                    />
                  </div>
                </div>
              </section>

              {/* Section 2: Data Konsumen */}
              <section
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5"
                ref={searchContainerRef}
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    2. Data Konsumen
                  </h3>
                  {selectedMasterCustomer ? (
                    <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Terhubung Master · {selectedMasterCustomer.customerCode}</span>
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      Cari Master Data atau isi manual
                    </span>
                  )}
                </div>

                {selectedMasterCustomer ? (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-900 text-emerald-400 flex items-center justify-center font-bold text-xs shrink-0">
                        {selectedMasterCustomer.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {selectedMasterCustomer.name}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums flex items-center gap-1.5 truncate mt-0.5">
                          <span>{selectedMasterCustomer.customerCode}</span>
                          <span aria-hidden="true">&middot;</span>
                          <span>{selectedMasterCustomer.phone}</span>
                          {selectedMasterCustomer.city && (
                            <>
                              <span aria-hidden="true">&middot;</span>
                              <span className="font-sans truncate">
                                {selectedMasterCustomer.city}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleClearSelectedCustomer}
                      className="px-3 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      Ganti Konsumen
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                    <input
                      type="text"
                      value={customerSearchQuery}
                      onChange={(e) => {
                        setCustomerSearchQuery(e.target.value);
                        setIsSearchDropdownOpen(true);
                        setCustomerName(e.target.value);
                      }}
                      onFocus={() => setIsSearchDropdownOpen(true)}
                      placeholder="Cari nama konsumen, nomor WhatsApp, atau kode (CUST-001)..."
                      className={`${inputBaseClass} pl-9 pr-8`}
                    />
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />

                    {isSearchDropdownOpen && (
                      <div className="absolute z-30 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100 animate-in fade-in">
                        <div className="px-3 py-2 bg-slate-50 text-[10px] text-slate-500 font-semibold uppercase tracking-wider flex items-center justify-between">
                          <span>Master Konsumen ({searchResults.length})</span>
                          <span>Klik untuk isi otomatis</span>
                        </div>

                        {searchResults.length === 0 ? (
                          <div className="p-4 text-center space-y-2">
                            <p className="text-xs text-slate-600">
                              Tidak ada konsumen cocok dengan "{customerSearchQuery}".
                            </p>
                            <button
                              type="button"
                              onClick={() => setIsQuickAddingCustomer(true)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Daftarkan "{customerSearchQuery}" ke Master</span>
                            </button>
                          </div>
                        ) : (
                          searchResults.map((cust) => (
                            <button
                              key={cust.id}
                              type="button"
                              onClick={() => handleSelectCustomer(cust)}
                              className="w-full text-left px-3 py-2.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 group"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-7 h-7 rounded-lg bg-slate-100 group-hover:bg-slate-900 group-hover:text-emerald-400 flex items-center justify-center font-bold text-xs text-slate-700 shrink-0 transition-colors">
                                  {cust.name.charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 text-xs truncate">
                                    {cust.name}
                                  </div>
                                  <div className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                                    {cust.customerCode} &middot; {cust.phone}
                                    {cust.city ? ` · ${cust.city}` : ''}
                                  </div>
                                </div>
                              </div>
                            </button>
                          ))
                        )}

                        <div className="px-3 py-2 bg-slate-50 flex items-center justify-between text-xs">
                          <span className="text-[11px] text-slate-500">
                            Belum ada di daftar?
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsQuickAddingCustomer(true)}
                            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Tambah Konsumen Baru</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {isQuickAddingCustomer && (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 text-xs">
                        Daftarkan Konsumen Baru Cepat
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsQuickAddingCustomer(false)}
                        className="text-slate-400 hover:text-slate-700 text-sm px-1"
                      >
                        &times;
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={customerSearchQuery}
                        onChange={(e) => setCustomerSearchQuery(e.target.value)}
                        placeholder="Nama lengkap konsumen..."
                        className={batchInputClass}
                      />
                      <input
                        type="text"
                        value={quickCustomerCity}
                        onChange={(e) => setQuickCustomerCity(e.target.value)}
                        placeholder="Kota domisili (opsional)..."
                        className={batchInputClass}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleQuickSaveNewCustomer}
                      className="w-full h-9 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors"
                    >
                      Simpan ke Master &amp; Pasang ke Faktur
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Nama Konsumen *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Nama lengkap"
                      className={`${inputBaseClass} font-semibold`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      No. WhatsApp / HP *
                    </label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="081234567890"
                      className={`${inputBaseClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Email (Opsional)
                    </label>
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="nama@email.com"
                      className={inputBaseClass}
                    />
                  </div>
                </div>
              </section>

              {/* Section 3: Transaksi & Kalkulasi Cashback */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    3. Nilai Transaksi &amp; Hak Cashback
                  </h3>
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-medium text-slate-600 flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={isCustomRate}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setIsCustomRate(checked);
                          if (checked && (!customRate || customRate <= 0)) {
                            setCustomRate(settings.flatPercentage);
                          }
                        }}
                        className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                      />
                      <span>Persentase Khusus</span>
                    </label>
                    {isCustomRate && (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="100"
                          value={customRate}
                          onChange={(e) => setCustomRate(parseFloat(e.target.value) || 0)}
                          className="w-16 h-7 px-2 text-xs bg-slate-50 border border-slate-300 rounded-md font-mono font-bold text-right"
                        />
                        <span className="font-semibold text-slate-700">%</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Total Nilai Belanja *
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400 font-mono text-xs">
                        Rp
                      </span>
                      <input
                        type="text"
                        required
                        value={
                          purchaseAmountInput
                            ? Number(purchaseAmountInput).toLocaleString('id-ID')
                            : ''
                        }
                        onChange={handleAmountChange}
                        placeholder="0"
                        className={`${inputBaseClass} pl-9 font-mono font-bold tabular-nums text-sm`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Rincian Barang / Keterangan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={itemsDescription}
                      onChange={(e) => setItemsDescription(e.target.value)}
                      placeholder="Contoh: Belanja bulanan / TV LED / Grosir"
                      className={inputBaseClass}
                    />
                  </div>
                </div>

                {/* Paket Hak Konsumen (Clean Segmented Control) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-slate-700">
                      Paket Hak Konsumen
                    </label>
                    <span className="text-[11px] text-slate-500">
                      Status Parsel:{' '}
                      <strong className={getParcel ? 'text-emerald-700' : 'text-slate-600'}>
                        {getParcel ? 'Dapat Parsel' : 'Tanpa Parsel'}
                      </strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 border border-slate-200 rounded-xl">
                    <button
                      type="button"
                      onClick={() => handleSelectBenefitType('cashback_parcel')}
                      className={`py-2 px-2 rounded-lg text-[11px] font-semibold transition-all text-center whitespace-nowrap ${
                        benefitType === 'cashback_parcel'
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      }`}
                    >
                      Cashback + Parsel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectBenefitType('cashback_only')}
                      className={`py-2 px-2 rounded-lg text-[11px] font-semibold transition-all text-center whitespace-nowrap ${
                        benefitType === 'cashback_only'
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      }`}
                    >
                      Cashback Saja
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectBenefitType('parcel_only')}
                      className={`py-2 px-2 rounded-lg text-[11px] font-semibold transition-all text-center whitespace-nowrap ${
                        benefitType === 'parcel_only'
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      }`}
                    >
                      Parcel Saja
                    </button>
                  </div>
                </div>

                {/* Live Calculation Readout */}
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap text-slate-800 font-semibold text-[11px]">
                      <Calculator className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Kalkulasi Cashback</span>
                      {benefitType !== 'parcel_only' && calculation.isBelowMinimum && (
                        <span className="text-amber-700">
                          &middot; Di bawah minimal belanja
                        </span>
                      )}
                      {benefitType !== 'parcel_only' && calculation.isCapped && (
                        <span className="text-sky-700">&middot; Dibatasi Max Cap</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono truncate">
                      {benefitType === 'parcel_only'
                        ? 'Paket Parcel Saja — Cashback tunai Rp 0'
                        : calculation.breakdown}
                    </div>
                  </div>
                  <div className="sm:text-right sm:border-l sm:border-slate-200 sm:pl-4 shrink-0">
                    <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
                      Cashback Diterima
                    </div>
                    <div
                      className={`text-lg font-extrabold font-mono tabular-nums leading-tight ${
                        benefitType === 'parcel_only'
                          ? 'text-slate-400 line-through'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatRupiah(effectiveCashbackAmount)}
                    </div>
                  </div>
                </div>
              </section>

              {/* Section 4: Status Pencairan & Catatan */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
                <div className="border-b border-slate-100 pb-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    4. Status Pencairan &amp; Catatan
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Status Pencairan
                    </label>
                    <select
                      value={claimStatus}
                      onChange={(e) => setClaimStatus(e.target.value as ClaimStatus)}
                      className={inputBaseClass}
                    >
                      <option value="pending">Menunggu Klaim Konsumen</option>
                      <option value="ready">Siap Dicairkan (Tervalidasi)</option>
                      <option value="disbursed">Sudah Dicairkan</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Metode Pencairan
                    </label>
                    <div className="h-10 px-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-semibold flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Tunai (Cash)</span>
                      </span>
                      <span className="text-[11px] text-slate-400 font-normal">
                        Kasir Toko
                      </span>
                    </div>
                  </div>
                </div>

                {claimStatus === 'disbursed' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Tanggal Dana Dicairkan
                    </label>
                    <input
                      type="date"
                      value={disbursedDate}
                      onChange={(e) => setDisbursedDate(e.target.value)}
                      className={`${inputBaseClass} font-mono`}
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Catatan Tambahan (Opsional)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Contoh: Pencairan tunai langsung di kasir / keterangan khusus"
                    className="w-full p-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 transition-colors"
                  />
                </div>
              </section>
            </div>

            {/* Footer */}
            <div className="px-4 py-3.5 sm:px-6 border-t border-slate-200 bg-white flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{editingInvoice ? 'Simpan Perubahan' : 'Simpan Faktur'}</span>
              </button>
            </div>
          </form>
        )}

        {/* ===============================================================
         * MODE B: BATCH / MULTI-INVOICE LEDGER ENTRY (BANYAK FAKTUR)
         * =============================================================== */}
        {entryMode === 'batch' && !editingInvoice && (
          <form
            onSubmit={handleBatchSubmit}
            className="flex flex-col flex-1 min-h-0 text-xs overflow-hidden"
          >
            <div className="p-3.5 sm:p-5 overflow-y-auto space-y-4 flex-1 bg-slate-50/40">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Compact Batch Defaults Panel */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Pengaturan Cepat Bawaan (Opsional)
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Terapkan tanggal, konsumen, paket, atau status yang sama ke seluruh baris.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyBatchDefaultsToAll}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Terapkan ke Semua</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                      Tanggal Bawaan
                    </label>
                    <input
                      type="date"
                      value={batchDefaultDate}
                      onChange={(e) => setBatchDefaultDate(e.target.value)}
                      className={`${batchInputClass} font-mono`}
                    />
                  </div>

                  <div className="relative" ref={batchDefaultCustRef}>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                      Konsumen Bawaan (Semua Baris)
                    </label>
                    {batchDefaultCustomer ? (
                      <div className="h-9 flex items-center justify-between gap-1.5 px-2.5 bg-slate-50 border border-slate-300 rounded-lg">
                        <span className="font-semibold text-slate-900 truncate">
                          {batchDefaultCustomer.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setBatchDefaultCustomer(null);
                            setBatchCustSearch('');
                          }}
                          className="text-slate-500 hover:text-slate-900 font-bold shrink-0 px-1"
                          title="Kosongkan konsumen bawaan"
                        >
                          &times;
                        </button>
                      </div>
                    ) : (
                      <>
                        <input
                          type="text"
                          value={batchCustSearch}
                          onChange={(e) => {
                            setBatchCustSearch(e.target.value);
                            setIsBatchCustDropdownOpen(true);
                          }}
                          onFocus={() => setIsBatchCustDropdownOpen(true)}
                          placeholder="Pilih 1 konsumen (opsional)..."
                          className={batchInputClass}
                        />
                        {isBatchCustDropdownOpen && (
                          <div className="absolute z-40 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto divide-y divide-slate-100">
                            {batchDefaultCustResults.length === 0 ? (
                              <div className="p-2.5 text-[11px] text-slate-500">
                                Tidak ditemukan di Master Konsumen.
                              </div>
                            ) : (
                              batchDefaultCustResults.map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => {
                                    setBatchDefaultCustomer(c);
                                    setIsBatchCustDropdownOpen(false);
                                    setBatchCustSearch('');
                                  }}
                                  className="w-full text-left px-3 py-2 hover:bg-slate-50 text-xs"
                                >
                                  <div className="font-bold text-slate-900">{c.name}</div>
                                  <div className="text-[10px] font-mono text-slate-500">
                                    {c.customerCode} &middot; {c.phone}
                                  </div>
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                      Paket Hak Bawaan
                    </label>
                    <select
                      value={batchDefaultBenefit}
                      onChange={(e) =>
                        setBatchDefaultBenefit(e.target.value as CustomerBenefitType)
                      }
                      className={batchInputClass}
                    >
                      <option value="cashback_parcel">Cashback + Parsel</option>
                      <option value="cashback_only">Cashback Saja</option>
                      <option value="parcel_only">Parcel Saja</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                      Status Pencairan Bawaan
                    </label>
                    <select
                      value={batchDefaultStatus}
                      onChange={(e) => setBatchDefaultStatus(e.target.value as ClaimStatus)}
                      className={batchInputClass}
                    >
                      <option value="pending">Menunggu Klaim</option>
                      <option value="ready">Siap Dicairkan</option>
                      <option value="disbursed">Sudah Dicairkan</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Ledger Table Container */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-visible">
                {/* Toolbar above rows */}
                <div className="px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 rounded-t-xl">
                  <div className="text-[11px] font-bold text-slate-700 flex items-center gap-2">
                    <span>Daftar Baris Faktur ({batchRows.length} baris)</span>
                    <span className="text-slate-300">&middot;</span>
                    <span className="font-normal text-slate-500">
                      Baris kosong otomatis dilewati
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowBatchNotesColumn((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors flex items-center gap-1 whitespace-nowrap ${
                      showBatchNotesColumn
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <FileText className="w-3 h-3" />
                    <span>{showBatchNotesColumn ? 'Sembunyikan Keterangan' : '+ Keterangan Barang'}</span>
                  </button>
                </div>

                {/* Desktop Column Header */}
                <div className="hidden lg:grid lg:grid-cols-24 gap-2 px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <div className="col-span-1 text-center">#</div>
                  <div className="col-span-3">No. Faktur *</div>
                  <div className="col-span-3">Tanggal *</div>
                  <div className="col-span-4">Konsumen *</div>
                  <div className="col-span-3">No. WA / HP *</div>
                  <div className="col-span-3">Total Belanja *</div>
                  <div className="col-span-3">Paket &amp; %</div>
                  <div className="col-span-2">Status</div>
                  <div className="col-span-2 text-right">Cashback &amp; Aksi</div>
                </div>

                {/* Rows */}
                <div className="divide-y divide-slate-100">
                  {batchRows.map((row, idx) => {
                    const rowCalc = calculateCashback(
                      row.purchaseAmount,
                      settings,
                      row.isCustomRate ? row.customRate : undefined
                    );
                    const rowCashback =
                      row.benefitType === 'parcel_only' ? 0 : rowCalc.cashbackAmount;
                    const untouched = isRowUntouched(row);
                    const rowSuggestions =
                      activeRowSearchId === row.rowId
                        ? filterCustomersByQuery(row.customerName, 6)
                        : [];

                    return (
                      <div
                        key={row.rowId}
                        className={`p-3 lg:px-3.5 lg:py-2.5 transition-colors ${
                          untouched ? 'bg-slate-50/40' : 'bg-white hover:bg-slate-50/50'
                        }`}
                      >
                        {/* Mobile Row Meta */}
                        <div className="flex lg:hidden items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-100">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-slate-900">
                              #{idx + 1}
                            </span>
                            {!untouched && (
                              <span className="font-mono tabular-nums font-bold text-emerald-700">
                                &middot; {formatRupiah(rowCashback)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={() => handleCopyCustomerFromAbove(idx)}
                                className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-semibold"
                              >
                                Sama Atas
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDuplicateBatchRow(row)}
                              className="p-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600"
                              title="Duplikat baris"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveBatchRow(row.rowId)}
                              disabled={batchRows.length <= 1}
                              className="p-1.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-600 disabled:opacity-40"
                              title="Hapus baris"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Aligned Row Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-24 gap-2 items-center">
                          {/* # */}
                          <div className="hidden lg:flex lg:col-span-1 flex-col items-center justify-center gap-0.5">
                            <span className="font-mono font-bold text-slate-700 text-[11px]">
                              {idx + 1}
                            </span>
                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={() => handleCopyCustomerFromAbove(idx)}
                                className="text-[9px] font-semibold text-emerald-700 hover:underline leading-none"
                                title="Samakan konsumen dengan baris di atas"
                              >
                                =atas
                              </button>
                            )}
                          </div>

                          {/* No. Faktur */}
                          <div className="lg:col-span-3">
                            <label className="lg:hidden block text-[10px] font-semibold text-slate-500 mb-0.5">
                              No. Faktur *
                            </label>
                            <input
                              type="text"
                              value={row.invoiceNumber}
                              onChange={(e) =>
                                updateBatchRow(row.rowId, (r) => ({
                                  ...r,
                                  invoiceNumber: e.target.value,
                                }))
                              }
                              placeholder="INV-..."
                              className={`${batchInputClass} font-mono`}
                            />
                          </div>

                          {/* Tanggal */}
                          <div className="lg:col-span-3">
                            <label className="lg:hidden block text-[10px] font-semibold text-slate-500 mb-0.5">
                              Tanggal *
                            </label>
                            <input
                              type="date"
                              value={row.date}
                              onChange={(e) =>
                                updateBatchRow(row.rowId, (r) => ({
                                  ...r,
                                  date: e.target.value,
                                }))
                              }
                              className={`${batchInputClass} font-mono px-2`}
                            />
                          </div>

                          {/* Konsumen + Autocomplete */}
                          <div className="lg:col-span-4 relative">
                            <label className="lg:hidden block text-[10px] font-semibold text-slate-500 mb-0.5">
                              Nama Konsumen *
                            </label>
                            <input
                              type="text"
                              value={row.customerName}
                              onFocus={() => setActiveRowSearchId(row.rowId)}
                              onBlur={() => {
                                setTimeout(() => {
                                  setActiveRowSearchId((curr) =>
                                    curr === row.rowId ? null : curr
                                  );
                                }, 180);
                              }}
                              onChange={(e) => {
                                const val = e.target.value;
                                setActiveRowSearchId(row.rowId);
                                updateBatchRow(row.rowId, (r) => ({
                                  ...r,
                                  customerName: val,
                                  selectedMasterCustomer:
                                    r.selectedMasterCustomer &&
                                    r.selectedMasterCustomer.name === val
                                      ? r.selectedMasterCustomer
                                      : null,
                                }));
                              }}
                              placeholder="Ketik / pilih Master..."
                              className={`${batchInputClass} font-semibold`}
                            />

                            {activeRowSearchId === row.rowId && rowSuggestions.length > 0 && (
                              <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-44 overflow-y-auto divide-y divide-slate-100">
                                {rowSuggestions.map((cust) => (
                                  <button
                                    key={cust.id}
                                    type="button"
                                    onMouseDown={(ev) => {
                                      ev.preventDefault();
                                      updateBatchRow(row.rowId, (r) => ({
                                        ...r,
                                        selectedMasterCustomer: cust,
                                        customerName: cust.name,
                                        customerPhone: cust.phone,
                                        customerEmail: cust.email || '',
                                      }));
                                      setActiveRowSearchId(null);
                                    }}
                                    className="w-full text-left px-2.5 py-2 hover:bg-slate-50 text-xs"
                                  >
                                    <div className="font-bold text-slate-900 truncate">
                                      {cust.name}
                                    </div>
                                    <div className="text-[10px] font-mono text-slate-500">
                                      {cust.customerCode} &middot; {cust.phone}
                                    </div>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* No WA */}
                          <div className="lg:col-span-3">
                            <label className="lg:hidden block text-[10px] font-semibold text-slate-500 mb-0.5">
                              No. WhatsApp / HP *
                            </label>
                            <input
                              type="tel"
                              value={row.customerPhone}
                              onChange={(e) =>
                                updateBatchRow(row.rowId, (r) => ({
                                  ...r,
                                  customerPhone: e.target.value,
                                }))
                              }
                              placeholder="0812..."
                              className={`${batchInputClass} font-mono`}
                            />
                          </div>

                          {/* Total Belanja */}
                          <div className="lg:col-span-3">
                            <label className="lg:hidden block text-[10px] font-semibold text-slate-500 mb-0.5">
                              Total Belanja (Rp) *
                            </label>
                            <div className="relative">
                              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-mono font-bold text-slate-400">
                                Rp
                              </span>
                              <input
                                type="text"
                                value={
                                  row.purchaseAmountInput
                                    ? Number(row.purchaseAmountInput).toLocaleString('id-ID')
                                    : ''
                                }
                                onChange={(e) => {
                                  const rawVal = e.target.value.replace(/\D/g, '');
                                  const num = Number(rawVal) || 0;
                                  updateBatchRow(row.rowId, (r) => ({
                                    ...r,
                                    purchaseAmount: num,
                                    purchaseAmountInput: rawVal,
                                  }));
                                }}
                                placeholder="0"
                                className={`${batchInputClass} pl-7 font-mono font-bold tabular-nums text-right`}
                              />
                            </div>
                          </div>

                          {/* Paket & % */}
                          <div className="lg:col-span-3 flex items-center gap-1">
                            <select
                              value={row.benefitType}
                              onChange={(e) =>
                                updateBatchRow(row.rowId, (r) => ({
                                  ...r,
                                  benefitType: e.target.value as CustomerBenefitType,
                                }))
                              }
                              className={`${batchInputClass} px-1.5 flex-1 min-w-0`}
                              aria-label="Paket hak baris"
                            >
                              <option value="cashback_parcel">CB + Parsel</option>
                              <option value="cashback_only">CB Saja</option>
                              <option value="parcel_only">Parsel Saja</option>
                            </select>

                            <button
                              type="button"
                              onClick={() =>
                                updateBatchRow(row.rowId, (r) => ({
                                  ...r,
                                  isCustomRate: !r.isCustomRate,
                                }))
                              }
                              className={`h-9 px-1.5 rounded-lg border text-[10px] font-mono font-bold shrink-0 transition-colors ${
                                row.isCustomRate
                                  ? 'bg-slate-900 border-slate-900 text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-800'
                              }`}
                              title="Aktifkan persentase khusus baris ini"
                            >
                              %
                            </button>

                            {row.isCustomRate && (
                              <input
                                type="number"
                                step="0.1"
                                min="0"
                                max="100"
                                value={row.customRate}
                                onChange={(e) =>
                                  updateBatchRow(row.rowId, (r) => ({
                                    ...r,
                                    customRate: parseFloat(e.target.value) || 0,
                                  }))
                                }
                                className="w-12 h-9 px-1 bg-white border border-slate-300 rounded-lg font-mono text-[11px] text-center shrink-0"
                              />
                            )}
                          </div>

                          {/* Status */}
                          <div className="lg:col-span-2">
                            <label className="lg:hidden block text-[10px] font-semibold text-slate-500 mb-0.5">
                              Status Pencairan
                            </label>
                            <select
                              value={row.claimStatus}
                              onChange={(e) =>
                                updateBatchRow(row.rowId, (r) => ({
                                  ...r,
                                  claimStatus: e.target.value as ClaimStatus,
                                }))
                              }
                              className={`${batchInputClass} px-1.5`}
                              aria-label="Status klaim baris"
                            >
                              <option value="pending">Menunggu</option>
                              <option value="ready">Siap Cair</option>
                              <option value="disbursed">Sudah Cair</option>
                            </select>
                          </div>

                          {/* Desktop Cashback & Actions */}
                          <div className="hidden lg:flex lg:col-span-2 items-center justify-end gap-1.5">
                            <div className="text-right min-w-0">
                              <div
                                className={`font-mono tabular-nums font-bold text-[11px] truncate ${
                                  untouched
                                    ? 'text-slate-300'
                                    : row.benefitType === 'parcel_only'
                                      ? 'text-slate-400'
                                      : 'text-emerald-700'
                                }`}
                              >
                                {untouched ? 'Rp 0' : formatRupiah(rowCashback)}
                              </div>
                              {!untouched && rowCalc.isBelowMinimum && row.benefitType !== 'parcel_only' && (
                                <div className="text-[9px] text-amber-600 leading-none">
                                  Min. belanja
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleDuplicateBatchRow(row)}
                                className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100"
                                title="Duplikat baris ini"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveBatchRow(row.rowId)}
                                disabled={batchRows.length <= 1}
                                className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                                title="Hapus baris"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Optional Notes / Description sub-row */}
                        {showBatchNotesColumn && (
                          <div className="mt-2 pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={row.itemsDescription}
                              onChange={(e) =>
                                updateBatchRow(row.rowId, (r) => ({
                                  ...r,
                                  itemsDescription: e.target.value,
                                }))
                              }
                              placeholder="Rincian barang / keterangan faktur (opsional)..."
                              className={batchInputClass}
                            />
                            <input
                              type="text"
                              value={row.notes}
                              onChange={(e) =>
                                updateBatchRow(row.rowId, (r) => ({
                                  ...r,
                                  notes: e.target.value,
                                }))
                              }
                              placeholder="Catatan pencairan tambahan (opsional)..."
                              className={batchInputClass}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Add Rows Footer Strip */}
                <div className="px-3.5 py-2.5 border-t border-slate-200 bg-slate-50/70 rounded-b-xl flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleAddBatchRows(1)}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Tambah 1 Baris</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddBatchRows(5)}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Tambah 5 Baris</span>
                    </button>
                  </div>

                  {batchRows.some((r) => isRowUntouched(r)) &&
                    batchRows.some((r) => !isRowUntouched(r)) && (
                      <button
                        type="button"
                        onClick={handleClearBlankBatchRows}
                        className="px-2.5 py-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 text-[11px] font-medium"
                      >
                        Bersihkan Baris Kosong
                      </button>
                    )}
                </div>
              </div>
            </div>

            {/* Batch Summary & Submit Footer */}
            <div className="px-4 py-3.5 sm:px-6 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <div>
                  <span className="text-slate-500">Siap Simpan: </span>
                  <strong className="font-mono tabular-nums text-slate-900">
                    {batchSummary.filledCount} faktur
                  </strong>
                </div>
                <span className="text-slate-300 hidden sm:inline">&middot;</span>
                <div>
                  <span className="text-slate-500">Total Belanja: </span>
                  <strong className="font-mono tabular-nums text-slate-900">
                    {formatRupiah(batchSummary.totalPurchase)}
                  </strong>
                </div>
                <span className="text-slate-300 hidden sm:inline">&middot;</span>
                <div>
                  <span className="text-slate-500">Total Cashback: </span>
                  <strong className="font-mono tabular-nums text-emerald-700">
                    {formatRupiah(batchSummary.totalCashback)}
                  </strong>
                </div>
                <span className="text-slate-300 hidden sm:inline">&middot;</span>
                <div>
                  <span className="text-slate-500">Parsel: </span>
                  <strong className="font-mono tabular-nums text-slate-900">
                    {batchSummary.parcelCount}x
                  </strong>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingBatch || batchSummary.filledCount === 0}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg shadow-xs transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  {isSavingBatch ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>
                    Simpan {batchSummary.filledCount > 0 ? `${batchSummary.filledCount} ` : ''}
                    Faktur
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
