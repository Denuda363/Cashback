import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Printer,
  X,
  ChevronLeft,
  ChevronRight,
  Layers,
  FileText,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Award,
  Code2,
  Building2,
  Download,
  Loader2,
  Globe,
  Lock,
  Bell,
  Camera,
  PenTool,
  Pencil,
  Smartphone,
  Upload,
  Calendar,
  Database,
  ArrowRight,
  ZoomIn,
  Clock,
  Users,
  Receipt,
  BarChart3,
  Trophy,
  Minus,
  Square,
  HelpCircle,
} from 'lucide-react';
import { CashbackSettings, CompanyProfile } from '../types/cashback';

interface PrintableGuideBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeName: string;
  companyProfile?: CompanyProfile;
  settings?: CashbackSettings;
}

interface TocEntry {
  code: string;
  title: string;
  subtitle?: string;
  page: number;
  level: 'front' | 'chapter' | 'section' | 'back';
}

const TOTAL_CONTENT_PAGES = 14;
const TOTAL_SHEETS = TOTAL_CONTENT_PAGES + 1; // 0 = Cover (full-bleed), 1..14 = Hal. 01..14
const APP_ACCESS_URL = 'https://cashback-sable-three.vercel.app/';

const TOC_ENTRIES: TocEntry[] = [
  { code: 'i', title: 'Kata Pengantar', subtitle: 'Sambutan & tujuan buku panduan', page: 1, level: 'front' },
  { code: 'ii', title: 'Daftar Isi', subtitle: 'Panduan bab dan nomor halaman', page: 2, level: 'front' },

  { code: 'BAB I', title: 'Pengenalan Aplikasi CashbackPro', subtitle: 'Mengenal manfaat, link akses & alur kerja', page: 3, level: 'chapter' },
  { code: '1.1', title: 'Apa Itu CashbackPro dan Manfaatnya?', page: 3, level: 'section' },
  { code: '1.2', title: 'Link Akses Resmi & Mengenal Tampilan Utama Aplikasi', page: 3, level: 'section' },
  { code: '1.3', title: 'Mengenal 3 Peran Pengguna (Petugas, Admin & Super User)', page: 4, level: 'section' },
  { code: '1.4', title: 'Alur Kerja Lengkap dari Awal hingga Selesai', page: 4, level: 'section' },

  { code: 'BAB II', title: 'Cara Penggunaan Aplikasi Lengkap', subtitle: 'Langkah praktis bergambar & mudah diikuti', page: 5, level: 'chapter' },
  { code: '2.1', title: 'Cara Masuk Mode Admin / Super User dengan PIN', page: 5, level: 'section' },
  { code: '2.2', title: 'Mengatur Aturan Cashback, Minimal Belanja, Maksimal & Parsel', page: 5, level: 'section' },
  { code: '2.3', title: 'Mengatur Letak Menu Navigasi, 10 Tema 3D & Gaya Jam', page: 6, level: 'section' },
  { code: '2.4', title: 'Mengisi Profil Perusahaan & Memasang Logo Toko', page: 6, level: 'section' },
  { code: '2.5', title: 'Mengelola Master Data Konsumen & Sinkronisasi Otomatis', page: 7, level: 'section' },
  { code: '2.6', title: 'Mencatat Faktur Manual & Impor Massal dari Excel (.xlsx)', page: 8, level: 'section' },
  { code: '2.7', title: 'Menyaring Data dengan Filter Tanggal Global & Tombol Hari Ini', page: 8, level: 'section' },
  { code: '2.8', title: 'Membaca Dashboard Analitik & Peringkat 10 Besar Konsumen', page: 9, level: 'section' },
  { code: '2.9', title: 'Mengedit Manual / Pembulatan Cashback di Rekap & Ekspor Excel', page: 9, level: 'section' },
  { code: '2.10', title: 'Cara Pencairan Tunai, Foto Bukti & Tanda Tangan Layar Penuh', page: 10, level: 'section' },
  { code: '2.11', title: 'Cara Memperbesar & Mengunduh Foto Bukti Serah Terima', page: 11, level: 'section' },
  { code: '2.12', title: 'Cara Mencetak Tanda Terima Resmi 2 Rangkap', page: 11, level: 'section' },
  { code: '2.13', title: 'Cara Mengajukan & Menyetujui (ACC) Pembatalan Pencairan', page: 12, level: 'section' },
  { code: '2.14', title: 'Menggunakan Pusat Notifikasi & Notifikasi Sistem Perangkat', page: 13, level: 'section' },
  { code: '2.15', title: 'Backup Data (.JSON), Restore & Instalasi Aplikasi (PWA)', page: 13, level: 'section' },

  { code: 'BAB III', title: 'Penutup, Tanya Jawab Ringkas & Kolofon', subtitle: 'Checklist harian, solusi cepat & profil pencipta', page: 14, level: 'back' },
];

const CHAPTER_SHORTCUTS = [
  { label: 'Cover', sheet: 0 },
  { label: 'Kata Pengantar', sheet: 1 },
  { label: 'Daftar Isi', sheet: 2 },
  { label: 'Pengenalan & Link', sheet: 3 },
  { label: 'PIN & Pengaturan', sheet: 5 },
  { label: 'Master & Faktur', sheet: 7 },
  { label: 'Rekap & Pembulatan', sheet: 9 },
  { label: 'Pencairan & Foto', sheet: 10 },
  { label: 'ACC Batal', sheet: 12 },
  { label: 'Notif & PWA', sheet: 13 },
  { label: 'Penutup', sheet: 14 },
];

interface BookPageShellProps {
  pageNumber: number;
  runningSection: string;
  storeName: string;
  visible: boolean;
  isExportingPdf?: boolean;
  children: React.ReactNode;
}

const BookPageShell: React.FC<BookPageShellProps> = ({
  pageNumber,
  runningSection,
  storeName,
  visible,
  isExportingPdf = false,
  children,
}) => {
  return (
    <section
      id={`book-sheet-${pageNumber}`}
      className={`book-sheet book-interior-sheet bg-white text-slate-900 mx-auto flex-col justify-between relative ${
        isExportingPdf
          ? 'w-[794px] min-h-[1122px] px-11 py-9 shadow-none border-0 rounded-none'
          : 'w-full max-w-[210mm] min-h-[297mm] print:min-h-[270mm] px-8 py-8 sm:px-11 sm:py-9 print:px-6 print:py-4 shadow-xl border border-slate-200 rounded-sm'
      } ${visible ? 'flex' : 'hidden print:flex'}`}
    >
      {/* Top Running Header */}
      <header className="pb-2 mb-4 print:mb-3.5 border-b border-slate-300 flex items-center justify-between gap-4 text-[10px] tracking-wider uppercase text-slate-500">
        <span className="font-semibold text-slate-700 text-left truncate max-w-[58%]">
          {runningSection}
        </span>
        <span className="font-mono text-slate-500 text-right truncate">
          CashbackPro &middot; {storeName}
        </span>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col">{children}</div>

      {/* Bottom Running Footer */}
      <footer className="pt-2 mt-4 print:mt-3.5 border-t border-slate-300 flex items-center justify-between gap-4 text-[10px] text-slate-500">
        <span className="text-left">
          Panduan Resmi Aplikasi &middot; Penyusun &amp; Developer:{' '}
          <strong className="text-slate-800">Denuda</strong>
        </span>
        <span className="font-mono font-semibold text-slate-700 tabular-nums text-right shrink-0">
          Hal. {String(pageNumber).padStart(2, '0')} / {TOTAL_CONTENT_PAGES}
        </span>
      </footer>
    </section>
  );
};

/* Reusable Figure Wrapper for Illustrated UI Diagrams */
const GuideFigure: React.FC<{
  figureNumber: string;
  caption: string;
  children: React.ReactNode;
}> = ({ figureNumber, caption, children }) => (
  <figure className="book-avoid-break rounded-xl border border-slate-300 bg-slate-50 overflow-hidden shadow-2xs my-2">
    <div className="p-3 bg-white border-b border-slate-200">{children}</div>
    <figcaption className="px-3 py-1.5 bg-slate-100 text-[10.5px] text-slate-700 flex items-center justify-between gap-2">
      <span>
        <strong className="text-slate-900 font-semibold">{figureNumber}:</strong> {caption}
      </span>
      <span className="font-mono text-[9.5px] text-emerald-700 font-bold shrink-0">
        ILUSTRASI LAYAR
      </span>
    </figcaption>
  </figure>
);

const StepBadge: React.FC<{ n: number | string }> = ({ n }) => (
  <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-600 text-white font-mono text-[9.5px] font-bold shrink-0">
    {n}
  </span>
);

export const PrintableGuideBookModal: React.FC<PrintableGuideBookModalProps> = ({
  isOpen,
  onClose,
  storeName,
  companyProfile,
  settings,
}) => {
  const [viewMode, setViewMode] = useState<'all' | 'single'>('all');
  const [activeSheet, setActiveSheet] = useState<number>(0);
  const [logoLoadError, setLogoLoadError] = useState<boolean>(false);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<{ current: number; total: number }>({
    current: 0,
    total: TOTAL_SHEETS,
  });
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const effectiveCompanyName = (companyProfile?.companyName || storeName || 'Mitra Niaga Utama').trim();
  const effectiveTagline =
    companyProfile?.tagline?.trim() || 'Program Apresiasi & Rekapitulasi Cashback Konsumen Resmi';
  const effectiveCityAddress =
    companyProfile?.address?.trim() || 'Dokumen Panduan Operasional Internal & Layanan Konsumen';
  const logoUrl = companyProfile?.logoUrl?.trim();

  useEffect(() => {
    setLogoLoadError(false);
  }, [logoUrl]);

  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('printing-book-guide');
    return () => {
      document.body.classList.remove('printing-book-guide');
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleJumpToSheet = (sheetIdx: number) => {
    const safeSheet = Math.max(0, Math.min(TOTAL_CONTENT_PAGES, sheetIdx));
    setActiveSheet(safeSheet);
    if (viewMode === 'all') {
      const el = document.getElementById(`book-sheet-${safeSheet}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const handlePrintBook = () => {
    window.print();
  };

  const handleExportPdf = async () => {
    if (isExportingPdf) return;
    setExportNotice(null);
    setIsExportingPdf(true);
    setExportProgress({ current: 0, total: TOTAL_SHEETS });

    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );

      const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
        import('jspdf'),
        import('html2canvas-pro'),
      ]);

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      const pageWidthMm = 210;
      const pageHeightMm = 297;

      for (let sheetIdx = 0; sheetIdx <= TOTAL_CONTENT_PAGES; sheetIdx++) {
        setExportProgress({ current: sheetIdx + 1, total: TOTAL_SHEETS });
        const pageEl = document.getElementById(`book-sheet-${sheetIdx}`);
        if (!pageEl) continue;

        const isCover = sheetIdx === 0;
        let canvas: HTMLCanvasElement;
        try {
          canvas = await html2canvas(pageEl, {
            scale: 2,
            useCORS: true,
            allowTaint: false,
            backgroundColor: isCover ? '#071316' : '#ffffff',
            width: pageEl.offsetWidth,
            height: pageEl.offsetHeight,
            scrollX: 0,
            scrollY: 0,
            logging: false,
            windowWidth: 1024,
          });
        } catch {
          canvas = await html2canvas(pageEl, {
            scale: 2,
            useCORS: false,
            allowTaint: false,
            backgroundColor: isCover ? '#071316' : '#ffffff',
            width: pageEl.offsetWidth,
            height: pageEl.offsetHeight,
            scrollX: 0,
            scrollY: 0,
            logging: false,
            windowWidth: 1024,
            ignoreElements: (el) => el.tagName === 'IMG',
          });
        }

        let imgData: string;
        try {
          imgData = canvas.toDataURL('image/jpeg', 0.94);
        } catch {
          const cleanCanvas = await html2canvas(pageEl, {
            scale: 2,
            useCORS: false,
            allowTaint: false,
            backgroundColor: isCover ? '#071316' : '#ffffff',
            width: pageEl.offsetWidth,
            height: pageEl.offsetHeight,
            scrollX: 0,
            scrollY: 0,
            logging: false,
            windowWidth: 1024,
            ignoreElements: (el) => el.tagName === 'IMG',
          });
          imgData = cleanCanvas.toDataURL('image/jpeg', 0.94);
          canvas = cleanCanvas;
        }

        if (sheetIdx > 0) {
          pdf.addPage('a4', 'portrait');
        }

        if (isCover) {
          // Full-bleed edge-to-edge Cover filling 100% of A4 paper (210mm x 297mm)
          pdf.addImage(imgData, 'JPEG', 0, 0, pageWidthMm, pageHeightMm, undefined, 'FAST');
        } else {
          const renderedHeightMm = (canvas.height * pageWidthMm) / canvas.width;
          if (renderedHeightMm <= pageHeightMm) {
            pdf.addImage(imgData, 'JPEG', 0, 0, pageWidthMm, renderedHeightMm, undefined, 'FAST');
          } else {
            const fitScale = pageHeightMm / renderedHeightMm;
            const fittedWidthMm = pageWidthMm * fitScale;
            const offsetX = (pageWidthMm - fittedWidthMm) / 2;
            pdf.addImage(imgData, 'JPEG', offsetX, 0, fittedWidthMm, pageHeightMm, undefined, 'FAST');
          }
        }
      }

      const safeCompanySlug =
        effectiveCompanyName
          .replace(/[^a-zA-Z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '') || 'CashbackPro';
      pdf.save(`Buku_Panduan_CashbackPro_${safeCompanySlug}.pdf`);
      setExportNotice('File PDF berhasil diekspor dan diunduh.');
    } catch (err) {
      console.error('Gagal export PDF buku panduan:', err);
      setExportNotice('Gagal mengekspor PDF otomatis. Silakan gunakan tombol Cetak Buku.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const modalContent = (
    <div
      className="book-guide-print-root fixed inset-0 z-[70] bg-slate-900/85 backdrop-blur-sm flex flex-col overflow-hidden print:static print:bg-white print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label="Buku Panduan Penggunaan Aplikasi CashbackPro"
    >
      {/* PDF Export Progress Overlay */}
      {isExportingPdf && (
        <div className="fixed inset-0 z-[95] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 print:hidden">
          <div className="bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 max-w-sm w-full p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Menyusun Dokumen PDF A4...</h3>
              <p className="text-xs text-slate-500 mt-1">
                Memproses halaman {exportProgress.current} dari {exportProgress.total} (Cover
                full-bleed)
              </p>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all duration-200"
                style={{
                  width: `${Math.round((exportProgress.current / exportProgress.total) * 100)}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Top Control Toolbar (Hidden on Print) */}
      <div className="print:hidden bg-slate-950 text-white border-b border-slate-800 px-3 sm:px-5 py-2.5 shrink-0">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          {/* Title & Meta */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-bold text-white truncate">
                Buku Panduan Resmi CashbackPro (Cetak &amp; Export PDF)
              </h2>
              <p className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                Cover Full Kertas + {TOTAL_CONTENT_PAGES} Halaman Isi (Hal. 1 Kata Pengantar) &middot;
                Lengkap Bergambar &middot; Oleh Denuda
              </p>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Toggle */}
            <div className="flex items-center bg-slate-900 border border-slate-700 rounded-lg p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-colors ${
                  viewMode === 'all'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Semua Halaman</span>
                <span className="sm:hidden">Semua</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('single')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-colors ${
                  viewMode === 'single'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Per Halaman</span>
                <span className="sm:hidden">Flip</span>
              </button>
            </div>

            {/* Direct Export PDF Button */}
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-bold text-xs rounded-lg shadow-sm transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Export PDF</span>
            </button>

            {/* Browser Print Button */}
            <button
              type="button"
              onClick={handlePrintBook}
              disabled={isExportingPdf}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs rounded-lg transition-colors"
            >
              <Printer className="w-4 h-4 text-emerald-300" />
              <span>Cetak Buku</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
              aria-label="Tutup Pratinjau Buku"
              title="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Second Strip: Quick Chapter Jump & Single-Page Navigation */}
        <div className="max-w-6xl mx-auto mt-2 pt-2 border-t border-slate-800/90 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {CHAPTER_SHORTCUTS.map((item) => (
              <button
                key={item.sheet}
                type="button"
                onClick={() => handleJumpToSheet(item.sheet)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                  activeSheet === item.sheet
                    ? 'bg-white/15 text-emerald-300 border border-emerald-500/40'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            {viewMode === 'single' && (
              <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-lg px-2 py-0.5">
                <button
                  type="button"
                  disabled={activeSheet <= 0}
                  onClick={() => setActiveSheet((s) => Math.max(0, s - 1))}
                  className="p-1 text-slate-300 hover:text-white disabled:opacity-35"
                  title="Halaman Sebelumnya"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-slate-200 tabular-nums px-1">
                  {activeSheet === 0 ? 'Cover' : `Hal. ${activeSheet} / ${TOTAL_CONTENT_PAGES}`}
                </span>
                <button
                  type="button"
                  disabled={activeSheet >= TOTAL_CONTENT_PAGES}
                  onClick={() => setActiveSheet((s) => Math.min(TOTAL_CONTENT_PAGES, s + 1))}
                  className="p-1 text-slate-300 hover:text-white disabled:opacity-35"
                  title="Halaman Berikutnya"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <span className="hidden md:inline text-[10px] text-slate-400">
              {exportNotice ? (
                <span className="text-emerald-300 font-semibold">{exportNotice}</span>
              ) : (
                <>
                  Cover otomatis dicetak penuh seukuran kertas A4 (<strong className="text-slate-200">Full-Bleed</strong>) pada Cetak &amp; Export PDF.
                </>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Scrollable A4 Book Canvas */}
      <div
        className={`flex-1 overflow-y-auto bg-slate-800/90 print:bg-white print:p-0 print:space-y-0 print:overflow-visible ${
          isExportingPdf
            ? 'w-[794px] min-w-[794px] mx-auto px-0 py-0 space-y-0 overflow-visible bg-white'
            : 'px-3 py-6 sm:px-6 sm:py-8 space-y-6'
        }`}
      >
        {/* =================================================================
         * SAMPUL / COVER RESMI (TANPA NOMOR HALAMAN - FULL-BLEED A4)
         * ================================================================= */}
        <section
          id="book-sheet-0"
          className={`book-sheet book-cover-sheet mx-auto overflow-hidden flex-col justify-between relative text-white ${
            isExportingPdf
              ? 'w-[794px] h-[1122px] min-h-[1122px] rounded-none shadow-none'
              : 'w-full max-w-[210mm] min-h-[297mm] print:w-[210mm] print:h-[297mm] print:min-h-[297mm] shadow-2xl rounded-sm'
          } ${isExportingPdf || viewMode === 'all' || activeSheet === 0 ? 'flex' : 'hidden print:flex'}`}
          style={{
            background: 'linear-gradient(155deg, #071316 0%, #0b2220 44%, #0f172a 100%)',
          }}
        >
          {/* Architectural Geometric Vector Backdrop */}
          <svg
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-30"
            viewBox="0 0 800 1120"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="coverGoldLine" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#34d399" stopOpacity="0.85" />
                <stop offset="50%" stopColor="#fbbf24" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.15" />
              </linearGradient>
            </defs>
            <line x1="64" y1="0" x2="64" y2="1120" stroke="#34d399" strokeOpacity="0.22" strokeWidth="1" />
            <line x1="736" y1="0" x2="736" y2="1120" stroke="#34d399" strokeOpacity="0.18" strokeWidth="1" />
            <line x1="0" y1="150" x2="800" y2="150" stroke="#fbbf24" strokeOpacity="0.2" strokeWidth="1" />
            <line x1="0" y1="920" x2="800" y2="920" stroke="#34d399" strokeOpacity="0.22" strokeWidth="1" />
            <circle cx="670" cy="230" r="190" fill="none" stroke="url(#coverGoldLine)" strokeWidth="1.2" />
            <circle cx="670" cy="230" r="135" fill="none" stroke="#fbbf24" strokeOpacity="0.25" strokeDasharray="6 6" strokeWidth="1" />
            <circle cx="670" cy="230" r="80" fill="none" stroke="#34d399" strokeOpacity="0.35" strokeWidth="1" />
            <polygon points="64,920 260,720 456,920" fill="none" stroke="#34d399" strokeOpacity="0.2" strokeWidth="1.2" />
            <polygon points="140,920 260,795 380,920" fill="none" stroke="#fbbf24" strokeOpacity="0.25" strokeWidth="1" />
          </svg>

          {/* Left Spine Accent Strip */}
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-3.5"
            style={{
              background: 'linear-gradient(180deg, #10b981 0%, #fbbf24 48%, #059669 100%)',
            }}
          />

          {/* Top Editorial Metadata Band */}
          <div
            className={`relative z-10 pt-11 pb-5 flex items-center justify-between gap-4 border-b border-emerald-400/20 ${
              isExportingPdf ? 'px-14' : 'px-10 sm:px-14 print:px-12'
            }`}
          >
            <div className="flex items-center gap-3 text-left">
              {logoUrl && !logoLoadError ? (
                <div className="w-11 h-11 rounded-lg bg-white/95 p-1.5 flex items-center justify-center shadow-md shrink-0">
                  <img
                    src={logoUrl}
                    alt={effectiveCompanyName}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoLoadError(true)}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div className="w-11 h-11 rounded-lg border border-amber-300/40 bg-emerald-950/80 flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5 text-amber-300" />
                </div>
              )}
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-emerald-300">
                  Dokumentasi Sistem Resmi
                </p>
                <p className="text-sm font-bold text-white tracking-wide">
                  {effectiveCompanyName}
                </p>
              </div>
            </div>

            <div className="text-right shrink-0">
              <span className="inline-block px-3 py-1 border border-amber-300/45 bg-amber-400/10 text-amber-200 font-mono text-[10px] tracking-[0.2em] uppercase">
                Edisi Resmi 2026
              </span>
            </div>
          </div>

          {/* Center Hero Typographic Composition */}
          <div
            className={`relative z-10 my-auto py-8 text-center flex flex-col items-center ${
              isExportingPdf ? 'px-14' : 'px-10 sm:px-14 print:px-12'
            }`}
          >
            {/* Geometric Crest Emblem Centered */}
            <div className="mb-7 flex items-center justify-center gap-4 w-full max-w-md">
              <div className="h-px flex-1 bg-gradient-to-l from-amber-300/60 via-emerald-400/40 to-transparent" />
              <div className="w-14 h-14 border border-emerald-400/50 bg-emerald-500/10 flex items-center justify-center rotate-45 shrink-0">
                <div className="w-7 h-7 border border-amber-300/70 flex items-center justify-center -rotate-45">
                  <ShieldCheck className="w-4 h-4 text-emerald-300" />
                </div>
              </div>
              <div className="h-px flex-1 bg-gradient-to-r from-amber-300/60 via-emerald-400/40 to-transparent" />
            </div>

            <p className="font-mono text-xs uppercase tracking-[0.28em] text-amber-300 mb-3">
              Manual Operasional &amp; Panduan Pengguna
            </p>

            <h1
              className={`font-book-display font-bold leading-[1.15] tracking-tight text-white ${
                isExportingPdf ? 'text-5xl' : 'text-4xl sm:text-5xl print:text-[44px]'
              }`}
            >
              Buku Panduan
              <span className="block text-emerald-300 mt-1.5">Aplikasi CashbackPro</span>
            </h1>

            <p className="font-book-serif text-[15px] sm:text-base text-slate-200/95 leading-[1.75] mt-6 max-w-xl text-center">
              Pedoman lengkap yang ringan, bergambar, dan mudah dipahami untuk mengelola program
              cashback, master data konsumen, pencairan tunai berbasis bukti foto dan tanda tangan
              digital, hingga pelaporan real-time lintas perangkat.
            </p>

            {/* Quick Highlight Matrix on Cover */}
            <div className="mt-9 w-full max-w-lg grid grid-cols-2 divide-x divide-white/15 border-t border-b border-white/15 py-4 text-center">
              <div className="px-4">
                <p className="text-[10px] font-mono uppercase tracking-widest text-emerald-300">
                  Cakupan Materi
                </p>
                <p className="text-xs sm:text-sm font-semibold text-white mt-1">
                  Pengenalan &amp; Tutorial Bergambar
                </p>
              </div>
              <div className="px-4">
                <p className="text-[10px] font-mono uppercase tracking-widest text-emerald-300">
                  Sasaran Pembaca
                </p>
                <p className="text-xs sm:text-sm font-semibold text-white mt-1">
                  Pimpinan, Admin &amp; Petugas
                </p>
              </div>
            </div>
          </div>

          {/* Bottom Authorship & Developer Recognition Plaque */}
          <div
            className={`relative z-10 pb-9 pt-6 bg-slate-950/70 border-t border-amber-300/25 ${
              isExportingPdf ? 'px-14' : 'px-10 sm:px-14 print:px-12'
            }`}
          >
            <div
              className={`flex justify-between gap-4 ${
                isExportingPdf
                  ? 'flex-row items-end'
                  : 'flex-col sm:flex-row print:flex-row sm:items-end print:items-end'
              }`}
            >
              <div className="text-left">
                <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-amber-300 mb-1">
                  Penyusun &amp; Developer Pencipta Aplikasi
                </p>
                <div className="flex items-center gap-2.5">
                  <span
                    className={`font-book-display font-bold tracking-wide text-white ${
                      isExportingPdf ? 'text-3xl' : 'text-2xl sm:text-3xl'
                    }`}
                  >
                    DENUDA
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-mono uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                    Creator &amp; Lead Architect
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1">{effectiveTagline}</p>
              </div>

              <div
                className={`text-[11px] text-slate-300 space-y-0.5 max-w-[260px] ${
                  isExportingPdf ? 'text-right' : 'text-left sm:text-right print:text-right'
                }`}
              >
                <p className="font-semibold text-white">{effectiveCompanyName}</p>
                <p className="text-slate-400 leading-snug">{effectiveCityAddress}</p>
                <p className="font-mono text-[10px] text-emerald-300 pt-0.5">
                  Hak Cipta &copy; 2026 Denuda &middot; Seluruh Hak Dilindungi
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* =================================================================
         * HALAMAN 1 : KATA PENGANTAR
         * ================================================================= */}
        <BookPageShell
          pageNumber={1}
          runningSection="Kata Pengantar"
          storeName={effectiveCompanyName}
          visible={isExportingPdf || viewMode === 'all' || activeSheet === 1}
          isExportingPdf={isExportingPdf}
        >
          <div className="flex-1 flex flex-col justify-between">
            <div>
              <div className="mb-7 text-center">
                <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-emerald-700 font-semibold">
                  Prakata Penyusun
                </p>
                <h2 className="font-book-display text-3xl font-bold text-slate-900 mt-1">
                  Kata Pengantar
                </h2>
                <div className="w-20 h-0.5 bg-slate-900 mx-auto mt-3" />
              </div>

              <div className="font-book-serif text-[13px] leading-[1.85] text-slate-800 space-y-4 text-justify">
                <p>
                  <span className="float-left font-book-display text-5xl font-bold leading-[0.82] pr-3 pt-1 text-emerald-800">
                    P
                  </span>
                  uji syukur ke hadirat Tuhan Yang Maha Esa atas rahmat dan karunia-Nya, sehingga
                  aplikasi <strong className="font-semibold text-slate-950">CashbackPro</strong>{' '}
                  beserta <em>Buku Panduan Penggunaan Resmi</em> ini dapat disusun dan hadir di
                  tangan Bapak/Ibu pengelola usaha, pimpinan, administrator, serta rekan-rekan
                  petugas di lapangan.
                </p>

                <p>
                  Selama ini, pembagian cashback sering kali terasa merepotkan jika masih dicatat
                  secara manual. Mulai dari salah hitung persentase, nama pelanggan yang tercatat
                  ganda, hingga lupa menyimpan bukti serah terima uang tunai. Aplikasi{' '}
                  <strong>CashbackPro</strong> diciptakan untuk membuat semua proses tersebut jauh
                  lebih ringan, cepat, rapi, dan transparan bagi pihak toko maupun konsumen.
                </p>

                <p>
                  Agar buku panduan ini mudah dipelajari siapa saja—bahkan bagi pengguna yang baru
                  pertama kali mencoba—penjelasannya sengaja ditulis dengan bahasa sehari-hari yang
                  ringan, lengkap dengan <strong>ilustrasi gambar tampilan layar</strong>, alamat
                  akses aplikasi resmi, serta panduan bertahap mulai dari mengatur persentase,
                  mencatat faktur, mencairkan uang tunai, melihat notifikasi, hingga mencadangkan
                  data.
                </p>

                <p>
                  Semoga buku panduan ini dapat menjadi pegangan kerja yang bermanfaat sehingga
                  pelayanan kepada pelanggan berjalan semakin lancar, tertib, dan terpercaya. Kritik
                  dan saran yang membangun senantiasa terbuka demi penyempurnaan aplikasi pada masa
                  mendatang.
                </p>
              </div>
            </div>

            {/* Formal Signature & Authorship Block */}
            <div
              className={`mt-8 pt-5 border-t border-slate-200 flex justify-between gap-6 ${
                isExportingPdf
                  ? 'flex-row items-end'
                  : 'flex-col sm:flex-row print:flex-row sm:items-end print:items-end'
              }`}
            >
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg max-w-sm text-left">
                <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-1">
                  Identitas Dokumen
                </p>
                <p className="text-xs text-slate-700 leading-relaxed text-justify">
                  Dokumen ini diterbitkan resmi sebagai panduan operasional{' '}
                  <strong>{effectiveCompanyName}</strong> dan dapat diperbanyak untuk keperluan
                  internal usaha.
                </p>
              </div>

              <div
                className={`min-w-[230px] shrink-0 ${
                  isExportingPdf ? 'text-right' : 'text-left sm:text-right print:text-right'
                }`}
              >
                <p className="text-xs text-slate-500">Indonesia, Edisi Tahun 2026</p>
                <p className="text-xs font-semibold text-slate-800 mt-0.5">
                  Penyusun &amp; Developer Pencipta Aplikasi,
                </p>
                <div
                  className={`my-3.5 h-10 flex items-center ${
                    isExportingPdf ? 'justify-end' : 'sm:justify-end print:justify-end'
                  }`}
                >
                  <span className="font-book-display italic text-2xl text-emerald-800 tracking-wide">
                    Denuda
                  </span>
                </div>
                <div className="border-t border-slate-800 pt-1.5">
                  <p className="text-sm font-bold text-slate-900 tracking-wide">DENUDA</p>
                  <p className="text-[11px] text-slate-500">
                    Software Architect &amp; Creator CashbackPro
                  </p>
                </div>
              </div>
            </div>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 2 : DAFTAR ISI LENGKAP
         * ================================================================= */}
        <BookPageShell
          pageNumber={2}
          runningSection="Daftar Isi Lengkap"
          storeName={effectiveCompanyName}
          visible={isExportingPdf || viewMode === 'all' || activeSheet === 2}
          isExportingPdf={isExportingPdf}
        >
          <div>
            <div className="mb-6 text-center">
              <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-emerald-700 font-semibold">
                Indeks Materi &amp; Navigasi Halaman
              </p>
              <h2 className="font-book-display text-3xl font-bold text-slate-900 mt-1">
                Daftar Isi
              </h2>
              <div className="w-20 h-0.5 bg-slate-900 mx-auto mt-3" />
            </div>

            <div className="space-y-1">
              {TOC_ENTRIES.map((entry, idx) => {
                const isChapter = entry.level === 'chapter' || entry.level === 'back';
                const isFront = entry.level === 'front';

                return (
                  <button
                    key={`${entry.code}-${idx}`}
                    type="button"
                    onClick={() => handleJumpToSheet(entry.page)}
                    className={`w-full text-left flex items-baseline gap-2 rounded px-1.5 transition-colors hover:bg-emerald-50/70 ${
                      isChapter
                        ? 'pt-2 pb-1 mt-1 border-t border-slate-200 font-bold text-slate-950'
                        : isFront
                        ? 'py-1 font-semibold text-slate-800'
                        : 'py-0.5 pl-5 text-slate-700'
                    }`}
                  >
                    <span
                      className={`font-mono shrink-0 text-left ${
                        isChapter
                          ? 'text-[11px] text-emerald-700 font-bold min-w-[52px]'
                          : isFront
                          ? 'text-[11px] text-slate-500 min-w-[30px]'
                          : 'text-[11px] text-slate-500 min-w-[34px]'
                      }`}
                    >
                      {entry.code}
                    </span>

                    <div className="shrink min-w-0 text-left">
                      <span className={isChapter ? 'text-[12px] tracking-tight' : 'text-[11px]'}>
                        {entry.title}
                      </span>
                      {entry.subtitle && (
                        <span
                          className={`text-[10px] font-normal text-slate-500 ml-1.5 ${
                            isExportingPdf ? 'inline' : 'hidden sm:inline print:inline'
                          }`}
                        >
                          &mdash; {entry.subtitle}
                        </span>
                      )}
                    </div>

                    <span className="flex-1 border-b border-dotted border-slate-400 min-w-[16px] mx-1.5" />

                    <span className="font-mono text-[11px] font-bold text-slate-900 tabular-nums shrink-0 text-right">
                      {String(entry.page).padStart(2, '0')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 p-3 rounded-lg border border-emerald-200 bg-emerald-50/60 flex items-center justify-between gap-3 text-[11px] text-emerald-950">
            <span className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                <strong>Alamat Akses Aplikasi:</strong>{' '}
                <span className="font-mono underline">{APP_ACCESS_URL}</span>
              </span>
            </span>
            <span className="font-mono text-[10px] text-emerald-800 shrink-0">Akses Cloud 24 Jam</span>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 3 : BAB I - PENGENALAN APLIKASI & LINK AKSES RESMI
         * ================================================================= */}
        <BookPageShell
          pageNumber={3}
          runningSection="Bab I · Mengenal Aplikasi &amp; Link Akses"
          storeName={effectiveCompanyName}
          visible={isExportingPdf || viewMode === 'all' || activeSheet === 3}
          isExportingPdf={isExportingPdf}
        >
          <div className="space-y-4">
            <div className="pb-3 border-b-2 border-slate-900 text-center">
              <p className="font-mono text-xs uppercase tracking-[0.22em] text-emerald-700 font-bold">
                Bab I &middot; Materi Pengenalan
              </p>
              <h2 className="font-book-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
                Mengenal CashbackPro &amp; Cara Mengaksesnya
              </h2>
            </div>

            {/* 1.1 */}
            <article className="space-y-1.5">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  1.1
                </span>
                <span>Apa Itu CashbackPro dan Manfaatnya?</span>
              </h3>
              <p className="text-[12px] leading-[1.68] text-slate-700 text-justify">
                Secara sederhana, <strong>CashbackPro</strong> adalah buku kas digital khusus untuk
                mengelola hadiah cashback dan parsel pelanggan agar tidak ada lagi hitungan meleset,
                nota terselip, atau nama pembeli yang tercatat dobel. Begitu faktur dimasukkan,
                aplikasi langsung menghitung hak cashback setiap pelanggan, menyimpan datanya secara
                aman di Cloud internet, dan menyiapkan bukti serah terima resmi saat uang tunai
                dibagikan.
              </p>
            </article>

            {/* 1.2 Access URL Highlight + Visual */}
            <article className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  1.2
                </span>
                <span>Link Akses Resmi &amp; Mengenal Tampilan Utama Aplikasi</span>
              </h3>

              {/* Prominent Access Link Card */}
              <div className="book-avoid-break p-3.5 rounded-xl border-2 border-emerald-600 bg-emerald-50/70 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-emerald-700 shrink-0" />
                    Alamat Website Resmi Aplikasi CashbackPro
                  </span>
                  <span className="text-[10px] font-mono bg-emerald-700 text-white px-2 py-0.5 rounded">
                    Bisa Dibuka di HP &amp; Laptop
                  </span>
                </div>
                <p className="font-mono text-sm font-bold text-slate-950 bg-white border border-emerald-300 rounded-lg px-3 py-2 text-center select-all">
                  {APP_ACCESS_URL}
                </p>
                <p className="text-[11.5px] text-slate-700 leading-[1.6] text-justify">
                  Buka aplikasi browser (Chrome, Edge, atau Safari) pada HP, tablet, atau komputer
                  Anda, lalu ketik persis alamat di atas pada kolom pencarian alamat website dan
                  tekan <strong>Enter</strong>. Tidak perlu membuat akun email baru karena semua
                  data tersinkron otomatis secara langsung.
                </p>
              </div>

              {/* Figure 1: Main App Screen Overview */}
              <GuideFigure
                figureNumber="Gambar 1"
                caption="Tampilan bilah alamat website & bagian utama layar aplikasi CashbackPro."
              >
                <div className="rounded-lg border border-slate-300 overflow-hidden bg-slate-100">
                  {/* Mock Browser Bar */}
                  <div className="bg-slate-200 px-3 py-1.5 flex items-center gap-2 border-b border-slate-300">
                    <div className="flex gap-1">
                      <span className="w-2 h-2 rounded-full bg-rose-400" />
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    </div>
                    <div className="flex-1 bg-white rounded px-2.5 py-0.5 text-[10px] font-mono text-slate-800 border border-slate-300 flex items-center gap-1.5">
                      <StepBadge n={1} />
                      <span className="truncate font-semibold">{APP_ACCESS_URL}</span>
                    </div>
                  </div>
                  {/* Mock App Shell */}
                  <div className="p-2.5 bg-white space-y-2">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2 gap-2">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-900">
                        <StepBadge n={2} />
                        <span className="px-2 py-0.5 bg-slate-900 text-white rounded">
                          Menu Halaman
                        </span>
                        <span className="text-slate-500 font-normal">
                          (Dashboard, 10 Besar, Faktur, Penerimaan, Rekap, Master)
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-300 text-[9.5px] font-bold text-amber-800">
                          <StepBadge n={3} />
                          <Lock className="w-2.5 h-2.5" /> Mode
                        </span>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-300 text-[9.5px] font-bold text-emerald-800">
                          <StepBadge n={4} />
                          <Bell className="w-2.5 h-2.5" /> Notif
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[9.5px] text-slate-600">
                      <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
                        <strong className="text-slate-900 block">① Alamat Website</strong>
                        Ketik link resmi untuk membuka aplikasi.
                      </div>
                      <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
                        <strong className="text-slate-900 block">② Menu Utama</strong>
                        Berpindah antar halaman secara mulus.
                      </div>
                      <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
                        <strong className="text-slate-900 block">③ Mode &amp; ④ Lonceng</strong>
                        Ganti PIN Admin &amp; lihat notif terbaru.
                      </div>
                    </div>
                  </div>
                </div>
              </GuideFigure>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 4 : BAB I - HAK AKSES PENGGUNA & ALUR KERJA SISTEM
         * ================================================================= */}
        <BookPageShell
          pageNumber={4}
          runningSection="Bab I · Peran Pengguna &amp; Alur Kerja"
          storeName={effectiveCompanyName}
          visible={isExportingPdf || viewMode === 'all' || activeSheet === 4}
          isExportingPdf={isExportingPdf}
        >
          <div className="space-y-5">
            {/* 1.3 */}
            <article className="space-y-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  1.3
                </span>
                <span>Mengenal 3 Peran Pengguna (Petugas, Admin &amp; Super User)</span>
              </h3>
              <p className="text-[12px] leading-[1.68] text-slate-700 text-justify">
                Supaya data keuangan tetap aman namun kasir atau petugas lapangan tetap nyaman
                bekerja, aplikasi membagi hak akses menjadi tiga mode yang sederhana:
              </p>

              <div className="overflow-hidden border border-slate-300 rounded-lg">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="py-2 px-3 font-bold text-left w-[20%]">Mode / Peran</th>
                      <th className="py-2 px-3 font-bold text-left w-[26%]">Cara Membuka</th>
                      <th className="py-2 px-3 font-bold text-left w-[54%]">
                        Hal yang Bisa Dilakukan
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr className="bg-white">
                      <td className="py-2 px-3 font-bold text-slate-900 align-top">Mode Petugas</td>
                      <td className="py-2 px-3 text-slate-600 align-top">
                        Langsung aktif saat link dibuka (aman untuk kasir).
                      </td>
                      <td className="py-2 px-3 text-slate-700 leading-[1.6] text-justify">
                        Mencairkan cashback tunai, memotret bukti, meminta tanda tangan konsumen,
                        mencetak Tanda Terima, melihat rekap secara lihat saja (<em>Read-Only</em>),
                        dan mengajukan pembatalan jika ada salah cair.
                      </td>
                    </tr>
                    <tr className="bg-slate-50/70">
                      <td className="py-2 px-3 font-bold text-emerald-800 align-top">Mode Admin</td>
                      <td className="py-2 px-3 text-slate-600 align-top">
                        Klik tombol gembok lalu ketik PIN Admin.
                      </td>
                      <td className="py-2 px-3 text-slate-700 leading-[1.6] text-justify">
                        Kendali penuh: tambah/edit/hapus faktur, impor Excel, kelola Master
                        Konsumen, edit pembulatan nominal cashback, ACC/tolak batal petugas, atur
                        rumus cashback, pasang logo toko, serta Backup &amp; Restore.
                      </td>
                    </tr>
                    <tr className="bg-white">
                      <td className="py-2 px-3 font-bold text-amber-800 align-top">
                        Mode Super User
                      </td>
                      <td className="py-2 px-3 text-slate-600 align-top">
                        Masuk melalui menu PIN memakai PIN Super User.
                      </td>
                      <td className="py-2 px-3 text-slate-700 leading-[1.6] text-justify">
                        Semua wewenang Admin ditambah fitur khusus untuk melihat{' '}
                        <strong>tanggal dan jam penginputan</strong> secara rinci pada setiap faktur,
                        data konsumen, dan struk digital.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </article>

            {/* 1.4 Visual Workflow */}
            <article className="space-y-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  1.4
                </span>
                <span>Alur Kerja Lengkap dari Awal hingga Selesai</span>
              </h3>
              <p className="text-[12px] leading-[1.68] text-slate-700 text-justify">
                Berikut adalah gambaran alur kerja sehari-hari agar Bapak/Ibu langsung paham
                bagaimana data mengalir mulai dari nota masuk sampai uang diserahkan kepada pembeli:
              </p>

              <GuideFigure
                figureNumber="Gambar 2"
                caption="Diagram alur kerja 5 langkah utama dalam aplikasi CashbackPro."
              >
                <div className="space-y-2">
                  {[
                    {
                      n: 1,
                      icon: Receipt,
                      title: 'Catat Nota / Faktur Belanja',
                      desc: 'Admin memasukkan nota baru manual atau impor puluhan faktur sekaligus via Excel (.xlsx).',
                      badge: 'Menu Rekap Faktur',
                    },
                    {
                      n: 2,
                      icon: Users,
                      title: 'Hitung Otomatis & Sinkron Master Konsumen',
                      desc: 'Sistem menghitung cashback sesuai aturan (% / Min / Max) dan menyatukan nama pelanggan agar tidak ganda.',
                      badge: 'Otomatis oleh Sistem',
                    },
                    {
                      n: 3,
                      icon: BarChart3,
                      title: 'Pantau Dashboard, 10 Besar & Edit Pembulatan',
                      desc: 'Cek omset di Dashboard, lihat 10 pembeli teratas, dan bulatkan total cashback jika perlu.',
                      badge: 'Menu Rekap & 10 Besar',
                    },
                    {
                      n: 4,
                      icon: Camera,
                      title: 'Cairkan Tunai, Foto Bukti & Tanda Tangan',
                      desc: 'Petugas menyerahkan uang, mengambil foto serah terima, dan konsumen tanda tangan di layar penuh.',
                      badge: 'Penerimaan Cashback',
                    },
                    {
                      n: 5,
                      icon: Printer,
                      title: 'Cetak Tanda Terima 2 Rangkap & Notifikasi Real-Time',
                      desc: 'Cetak bukti arsip toko & konsumen, sementara notifikasi langsung terkirim ke perangkat tim.',
                      badge: 'Arsip & Notif Perangkat',
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.n}
                        className="flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 bg-slate-50/70"
                      >
                        <div className="w-7 h-7 rounded-lg bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0">
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-slate-900">
                              Langkah {item.n}: {item.title}
                            </span>
                            <span className="text-[9px] font-mono bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded shrink-0">
                              {item.badge}
                            </span>
                          </div>
                          <p className="text-[10.5px] text-slate-600 leading-snug mt-0.5">
                            {item.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </GuideFigure>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 5 : BAB II - PIN ADMIN & PENGATURAN ATURAN CASHBACK
         * ================================================================= */}
        <BookPageShell
          pageNumber={5}
          runningSection="Bab II · Masuk Admin &amp; Aturan Cashback"
          storeName={effectiveCompanyName}
          visible={isExportingPdf || viewMode === 'all' || activeSheet === 5}
          isExportingPdf={isExportingPdf}
        >
          <div className="space-y-4">
            <div className="pb-3 border-b-2 border-slate-900 text-center">
              <p className="font-mono text-xs uppercase tracking-[0.22em] text-emerald-700 font-bold">
                Bab II &middot; Panduan Praktis Bergambar
              </p>
              <h2 className="font-book-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
                Cara Penggunaan Aplikasi
              </h2>
            </div>

            {/* 2.1 */}
            <article className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.1
                </span>
                <span>Cara Masuk Mode Admin / Super User dengan PIN</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.65] text-justify">
                Saat baru dibuka, aplikasi selalu berada di <strong>Mode Petugas</strong>. Jika
                ingin mengubah pengaturan, menambah faktur, atau mengedit data konsumen, tekan
                tombol <strong>&ldquo;Mode Admin&rdquo;</strong> di pojok kanan/bawah menu lalu
                masukkan PIN Admin (atau PIN Super User untuk membuka tampilan tanggal &amp; jam
                input).
              </p>

              <GuideFigure
                figureNumber="Gambar 3"
                caption="Cara membuka Mode Admin / Super User melalui jendela PIN."
              >
                <div
                  className={`grid gap-3 items-center ${
                    isExportingPdf ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2'
                  }`}
                >
                  <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5 text-[10.5px]">
                    <div className="flex items-center gap-1.5 font-bold text-slate-900">
                      <StepBadge n={1} /> Klik Tombol Gembok di Menu
                    </div>
                    <div className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md inline-flex items-center gap-1.5 font-bold text-slate-800 text-[10px]">
                      <Lock className="w-3 h-3 text-amber-600" />
                      <span>Masuk Mode Admin</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-bold text-slate-900 pt-1">
                      <StepBadge n={2} /> Ketik PIN lalu Tekan Buka Akses
                    </div>
                    <p className="text-[10px] text-slate-600 leading-snug">
                      Setelah selesai bekerja, klik <strong>Kunci / Pindah ke Petugas</strong> agar
                      data aman kembali.
                    </p>
                  </div>

                  <div className="p-2.5 rounded-lg border border-slate-800 bg-slate-900 text-white space-y-2 text-[10px]">
                    <div className="flex items-center justify-between border-b border-slate-700 pb-1">
                      <span className="font-bold flex items-center gap-1">
                        <Lock className="w-3 h-3 text-emerald-400" /> Verifikasi PIN Admin
                      </span>
                      <span className="text-slate-400">×</span>
                    </div>
                    <div className="bg-slate-800 border border-slate-600 rounded px-2 py-1 font-mono tracking-widest text-center text-emerald-300">
                      &bull; &bull; &bull; &bull; &bull; &bull;
                    </div>
                    <div className="bg-emerald-500 text-slate-950 font-bold text-center py-1 rounded">
                      Buka Akses Admin
                    </div>
                  </div>
                </div>
              </GuideFigure>
            </article>

            {/* 2.2 */}
            <article className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.2
                </span>
                <span>Mengatur Aturan Cashback, Minimal Belanja, Maksimal &amp; Parsel</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.65] text-justify">
                Masuk ke menu <strong>Pengaturan</strong> (ikon roda gigi). Jendela ini dapat
                diperkecil (<em>Minimize</em>) maupun diperbesar layar penuh (<em>Maximize</em>)
                seperti jendela Windows. Atur rumus persentase <strong>Flat</strong> atau{' '}
                <strong>Tiered</strong>, isi <strong>Minimal Belanja</strong> (batas bawah agar
                mendapat cashback), aktifkan <strong>Batas Maksimal (Cap)</strong> bila tiap nota
                dibatasi nilai tertingginya, serta tentukan syarat belanja untuk hak <strong>Parsel</strong>.
              </p>

              <GuideFigure
                figureNumber="Gambar 4"
                caption="Pengaturan aturan cashback beserta tombol Minimize, Maximize, Min & Max."
              >
                <div className="rounded-lg border border-slate-300 overflow-hidden bg-white text-[10px]">
                  <div className="bg-slate-100 px-2.5 py-1.5 border-b border-slate-200 flex items-center justify-between">
                    <span className="font-bold text-slate-800">
                      Pengaturan Sistem &amp; Aturan Cashback
                    </span>
                    <div className="flex items-center gap-1">
                      <StepBadge n={1} />
                      <span className="p-0.5 bg-white border border-slate-300 rounded">
                        <Minus className="w-2.5 h-2.5" />
                      </span>
                      <span className="p-0.5 bg-white border border-slate-300 rounded">
                        <Square className="w-2.5 h-2.5" />
                      </span>
                      <span className="px-1 bg-rose-600 text-white rounded text-[9px]">×</span>
                    </div>
                  </div>
                  <div
                    className={`p-2.5 grid gap-2 ${
                      isExportingPdf ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2'
                    }`}
                  >
                    <div className="p-2 rounded border border-emerald-300 bg-emerald-50/60 space-y-1">
                      <div className="flex items-center gap-1 font-bold text-slate-900">
                        <StepBadge n={2} /> Skema Flat / Tiered
                      </div>
                      <p className="text-slate-600">
                        Contoh: <strong>2% Flat</strong> atau bertingkat sesuai nominal belanja.
                      </p>
                    </div>
                    <div className="p-2 rounded border border-slate-200 bg-slate-50 space-y-1">
                      <div className="flex items-center gap-1 font-bold text-slate-900">
                        <StepBadge n={3} /> Batas Min &amp; Max Cashback
                      </div>
                      <p className="text-slate-600">
                        Min Belanja: <strong>Rp100.000</strong> &middot; Max Cap:{' '}
                        <strong>Rp1.000.000</strong>.
                      </p>
                    </div>
                  </div>
                </div>
              </GuideFigure>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 6 : BAB II - TEMA 3D, NAVIGASI & PROFIL PERUSAHAAN
         * ================================================================= */}
        <BookPageShell
          pageNumber={6}
          runningSection="Bab II · Tampilan 3D, Navigasi &amp; Profil"
          storeName={effectiveCompanyName}
          visible={isExportingPdf || viewMode === 'all' || activeSheet === 6}
          isExportingPdf={isExportingPdf}
        >
          <div className="space-y-5">
            {/* 2.3 */}
            <article className="space-y-2">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.3
                </span>
                <span>Mengatur Letak Menu Navigasi, 10 Tema 3D &amp; Gaya Jam</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.68] text-justify">
                Masih di tab pertama menu <strong>Pengaturan</strong>, Bapak/Ibu bebas menyesuaikan
                kenyamanan tampilan aplikasi: pilih letak menu di <strong>Samping (Sidebar)</strong>{' '}
                untuk layar komputer, <strong>Atas (Top Bar)</strong> agar halaman lebih lebar, atau{' '}
                <strong>Bawah (Dock Jempol)</strong> agar sangat mudah dijangkau ibu jari saat
                memakai HP. Tersedia pula <strong>10 pilihan Tema 3D</strong> dan{' '}
                <strong>Gaya Jam</strong> yang langsung berubah saat diklik.
              </p>

              <GuideFigure
                figureNumber="Gambar 5"
                caption="Tiga pilihan tata letak navigasi agar nyaman dipakai di Laptop maupun HP."
              >
                <div className="grid grid-cols-3 gap-2 text-center text-[10px]">
                  <div className="p-2 rounded border border-emerald-500 bg-emerald-50/70">
                    <div className="h-8 rounded border border-slate-300 bg-white flex overflow-hidden mb-1">
                      <div className="w-3 bg-slate-900" />
                      <div className="flex-1 bg-slate-100" />
                    </div>
                    <strong className="text-slate-900 block">1. Samping (Sidebar)</strong>
                    <span className="text-slate-600">Nyaman di Laptop / PC</span>
                  </div>
                  <div className="p-2 rounded border border-slate-200 bg-white">
                    <div className="h-8 rounded border border-slate-300 bg-white flex flex-col overflow-hidden mb-1">
                      <div className="h-2.5 bg-slate-900" />
                      <div className="flex-1 bg-slate-100" />
                    </div>
                    <strong className="text-slate-900 block">2. Atas (Top Bar)</strong>
                    <span className="text-slate-600">Tampilan lebar penuh</span>
                  </div>
                  <div className="p-2 rounded border border-slate-200 bg-white">
                    <div className="h-8 rounded border border-slate-300 bg-white flex flex-col overflow-hidden mb-1">
                      <div className="flex-1 bg-slate-100" />
                      <div className="h-2.5 bg-slate-900" />
                    </div>
                    <strong className="text-slate-900 block">3. Bawah (Dock HP)</strong>
                    <span className="text-slate-600">Ideal untuk Ponsel</span>
                  </div>
                </div>
              </GuideFigure>
            </article>

            {/* 2.4 */}
            <article className="space-y-2">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.4
                </span>
                <span>Mengisi Profil Perusahaan &amp; Memasang Logo Toko</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.68] text-justify">
                Klik tab kedua bertuliskan <strong>&ldquo;Profil Perusahaan / Toko&rdquo;</strong>.
                Di sini Admin bisa mengunggah gambar <strong>Logo Usaha</strong> (PNG/JPG), mengisi
                nama perusahaan, slogan, alamat lengkap, nomor telepon, dan nama penanggung jawab.
                Identitas ini akan langsung muncul di menu navigasi, Struk Digital, Tanda Terima
                Resmi 2 Rangkap, dan halaman sampul buku panduan ini.
              </p>

              <GuideFigure
                figureNumber="Gambar 6"
                caption="Halaman Profil Perusahaan untuk memasang logo dan kop tanda terima."
              >
                <div
                  className={`grid gap-3 items-center text-[10.5px] ${
                    isExportingPdf ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2'
                  }`}
                >
                  <div className="p-2.5 rounded-lg border border-dashed border-emerald-400 bg-emerald-50/50 flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-lg bg-white border border-slate-300 flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5 text-emerald-700" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1 font-bold text-slate-900">
                        <StepBadge n={1} /> Upload Logo Toko
                      </div>
                      <p className="text-[10px] text-slate-600">
                        Klik pilih file gambar logo dari galeri atau komputer.
                      </p>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
                    <div className="flex items-center gap-1 font-bold text-slate-900">
                      <StepBadge n={2} /> Isi Nama, Alamat &amp; Simpan
                    </div>
                    <p className="text-[10px] text-slate-600">
                      Jangan lupa tekan tombol hijau <strong>Simpan Pengaturan &amp; Profil</strong>{' '}
                      di pojok kanan bawah.
                    </p>
                  </div>
                </div>
              </GuideFigure>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 7 : BAB II - MASTER DATA KONSUMEN & SINKRONISASI REAL
         * ================================================================= */}
        <BookPageShell
          pageNumber={7}
          runningSection="Bab II · Master Data Konsumen"
          storeName={effectiveCompanyName}
          visible={isExportingPdf || viewMode === 'all' || activeSheet === 7}
          isExportingPdf={isExportingPdf}
        >
          <div className="space-y-4">
            <article className="space-y-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.5
                </span>
                <span>Mengelola Master Data Konsumen &amp; Sinkronisasi Otomatis</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.7] text-justify">
                Menu <strong>Master Konsumen</strong> berfungsi seperti buku alamat pelanggan resmi.
                Setiap pelanggan yang tercatat punya kode unik otomatis (misalnya <code>CST-001</code>),
                nomor HP/WhatsApp yang valid, alamat, dan status aktif. Hebatnya lagi, aplikasi ini
                punya fitur pintar <strong>Anti-Duplikasi</strong>: meskipun petugas kadang mengetik
                huruf besar/kecil berbeda atau kelebihan spasi (misalnya <em>&ldquo;Toko Berkah&rdquo;</em>{' '}
                dan <em>&ldquo;TOKO BERKAH&rdquo;</em>), sistem otomatis menggabungkannya sebagai
                satu konsumen yang sama agar data tetap nyata dan bersih.
              </p>

              <ol className="list-decimal list-outside ml-5 space-y-1.5 text-[12px] text-slate-700 leading-[1.68] text-justify">
                <li>
                  <strong>Tambah Satu per Satu:</strong> Klik tombol{' '}
                  <strong>&ldquo;+ Tambah Konsumen&rdquo;</strong>, isi nama lengkap, nomor HP/WA,
                  dan alamat lalu simpan.
                </li>
                <li>
                  <strong>Impor Ratusan Data via Excel:</strong> Klik{' '}
                  <strong>&ldquo;Import Excel&rdquo;</strong> jika sudah punya daftar pelanggan di
                  file Excel agar tidak perlu mengetik ulang dari nol.
                </li>
                <li>
                  <strong>Sinkronkan Data Real:</strong> Tekan tombol{' '}
                  <strong>&ldquo;Sinkronkan dengan Faktur&rdquo;</strong> bila ingin menarik nama
                  konsumen dari nota faktur yang sudah masuk agar otomatis terdaftar rapi di Master
                  Konsumen.
                </li>
              </ol>

              <GuideFigure
                figureNumber="Gambar 7"
                caption="Tombol penting pada halaman Master Konsumen dan daftar pelanggan."
              >
                <div className="space-y-2 text-[10px]">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                    <span className="font-bold text-slate-900 text-[11px]">
                      Master Data Konsumen
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-50 border border-blue-200 text-blue-800 font-semibold">
                        <StepBadge n={1} /> Sinkronkan Data
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                        <StepBadge n={2} /> Import Excel
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 text-white font-semibold">
                        <StepBadge n={3} /> + Tambah Konsumen
                      </span>
                    </div>
                  </div>
                  <div className="rounded border border-slate-200 overflow-hidden">
                    <div className="grid grid-cols-4 bg-slate-100 px-2.5 py-1 font-bold text-slate-700">
                      <span>Kode</span>
                      <span>Nama Pelanggan</span>
                      <span>No. WhatsApp</span>
                      <span>Status</span>
                    </div>
                    <div className="grid grid-cols-4 px-2.5 py-1.5 bg-white border-t border-slate-100 items-center">
                      <span className="font-mono text-slate-600">CST-001</span>
                      <span className="font-semibold text-slate-900">Budi Santoso</span>
                      <span className="font-mono text-slate-600">0812-3456-7890</span>
                      <span className="text-emerald-700 font-bold">Aktif</span>
                    </div>
                  </div>
                </div>
              </GuideFigure>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 8 : BAB II - INPUT FAKTUR, IMPORT EXCEL & FILTER TANGGAL
         * ================================================================= */}
        <BookPageShell
          pageNumber={8}
          runningSection="Bab II · Pencatatan Faktur &amp; Filter Tanggal"
          storeName={effectiveCompanyName}
          visible={isExportingPdf || viewMode === 'all' || activeSheet === 8}
          isExportingPdf={isExportingPdf}
        >
          <div className="space-y-4">
            {/* 2.6 */}
            <article className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.6
                </span>
                <span>Mencatat Faktur Manual &amp; Impor Massal dari Excel (.xlsx)</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.65] text-justify">
                Di menu <strong>Rekap Faktur</strong>, Admin mencatat semua transaksi belanja
                konsumen. Klik <strong>&ldquo;+ Input Faktur&rdquo;</strong> untuk mengisi satu nota
                secara manual (ketik nama pembeli, otomatis muncul saran dari Master Konsumen), atau
                klik <strong>&ldquo;Import Excel&rdquo;</strong> lalu unggah file{' '}
                <code>.xlsx</code> untuk memasukkan banyak nota sekaligus dalam hitungan detik.
              </p>

              <GuideFigure
                figureNumber="Gambar 8"
                caption="Formulir Input Faktur Manual dan langkah Import Excel massal."
              >
                <div
                  className={`grid gap-2.5 text-[10px] ${
                    isExportingPdf ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2'
                  }`}
                >
                  <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                    <div className="font-bold text-slate-900 flex items-center gap-1">
                      <StepBadge n={1} /> Input Faktur Satuan
                    </div>
                    <div className="bg-white border border-slate-200 rounded p-1.5 space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Konsumen:</span>
                        <strong className="text-slate-800">Pilih dari Master</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Nominal Belanja:</span>
                        <strong className="text-slate-800">Rp2.500.000</strong>
                      </div>
                      <div className="flex justify-between border-t border-slate-100 pt-1 text-emerald-700">
                        <span>Cashback Otomatis:</span>
                        <strong>Rp50.000</strong>
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg border border-emerald-200 bg-emerald-50/50 space-y-1.5">
                    <div className="font-bold text-slate-900 flex items-center gap-1">
                      <StepBadge n={2} /> Import Excel (.xlsx)
                    </div>
                    <p className="text-slate-600 leading-snug">
                      Unduh templat Excel, isi kolom faktur, lalu unggah file. Sistem otomatis
                      mengecek apakah ada nomor faktur kembar sebelum disimpan ke Cloud.
                    </p>
                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-700 text-white font-semibold">
                      <Upload className="w-3 h-3" /> Pilih File .xlsx
                    </div>
                  </div>
                </div>
              </GuideFigure>
            </article>

            {/* 2.7 */}
            <article className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.7
                </span>
                <span>Menyaring Data dengan Filter Tanggal Global &amp; Tombol Hari Ini</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.65] text-justify">
                Di bagian atas aplikasi selalu tampil <strong>Banner Jam Hidup</strong> dan{' '}
                <strong>Bilah Filter Tanggal</strong>. Jika Anda memilih tanggal mulai dan tanggal
                akhir, maka seluruh isi Dashboard, 10 Besar, Rekap Faktur, Rekap Konsumen, sampai
                Penerimaan Cashback otomatis menyesuaikan periode tanggal tersebut.
              </p>

              <GuideFigure
                figureNumber="Gambar 9"
                caption="Cara cepat melihat transaksi Hari Ini atau menyaring rentang tanggal tertentu."
              >
                <div className="space-y-2 text-[10px]">
                  <div className="p-2 rounded-lg bg-slate-900 text-white flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-emerald-400" />
                      <span className="font-mono font-bold text-xs">14:25:09 WIB</span>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white font-bold">
                      <StepBadge n={1} /> Klik Tanggal Ini untuk Filter Khusus Hari Ini
                    </span>
                  </div>
                  <div className="p-2 rounded-lg border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                      <StepBadge n={2} /> <Calendar className="w-3 h-3 text-emerald-700" /> Dari
                      Tgl: <code className="bg-white px-1.5 py-0.5 border rounded">01/11/2026</code>{' '}
                      s.d. <code className="bg-white px-1.5 py-0.5 border rounded">30/11/2026</code>
                    </span>
                    <span className="px-2 py-0.5 bg-white border border-slate-300 rounded text-slate-700">
                      Reset Semua Tanggal
                    </span>
                  </div>
                </div>
              </GuideFigure>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 9 : BAB II - DASHBOARD, 10 BESAR & EDIT PEMBULATAN REKAP
         * ================================================================= */}
        <BookPageShell
          pageNumber={9}
          runningSection="Bab II · Dashboard, 10 Besar &amp; Edit Pembulatan"
          storeName={effectiveCompanyName}
          visible={isExportingPdf || viewMode === 'all' || activeSheet === 9}
          isExportingPdf={isExportingPdf}
        >
          <div className="space-y-4">
            {/* 2.8 */}
            <article className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.8
                </span>
                <span>Membaca Dashboard Analitik &amp; Peringkat 10 Besar Konsumen</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.65] text-justify">
                Menu <strong>Dashboard</strong> menampilkan rangkuman omset toko, total cashback,
                dana yang sudah dicairkan, sisa yang belum cair, serta grafik tren bulanan. Sedangkan
                menu <strong>10 Besar</strong> menampilkan sepuluh pelanggan dengan total belanja
                terbanyak secara bersih (tanpa label tier) lengkap dengan hak parselnya. Klik nama
                pelanggan untuk langsung melihat seluruh nota belanjanya.
              </p>

              <GuideFigure
                figureNumber="Gambar 10"
                caption="Ringkasan kartu Dashboard dan papan peringkat 10 Besar Konsumen."
              >
                <div className="grid grid-cols-3 gap-2 text-[10px]">
                  <div className="p-2 rounded bg-slate-900 text-white">
                    <span className="text-slate-400 block">Total Belanja</span>
                    <strong className="text-xs font-mono text-emerald-400">Rp125.000.000</strong>
                  </div>
                  <div className="p-2 rounded bg-emerald-50 border border-emerald-200">
                    <span className="text-emerald-800 block">Sudah Cair (Lunas)</span>
                    <strong className="text-xs font-mono text-emerald-900">Rp1.850.000</strong>
                  </div>
                  <div className="p-2 rounded bg-amber-50 border border-amber-200 flex items-center justify-between">
                    <div>
                      <span className="text-amber-800 block">Top #1 Pembeli</span>
                      <strong className="text-xs text-slate-900">CV Maju Jaya</strong>
                    </div>
                    <Trophy className="w-4 h-4 text-amber-600 shrink-0" />
                  </div>
                </div>
              </GuideFigure>
            </article>

            {/* 2.9 */}
            <article className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.9
                </span>
                <span>Mengedit Manual / Pembulatan Cashback di Rekap &amp; Ekspor Excel</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.65] text-justify">
                Kadang total hitungan cashback memiliki angka pecahan (misalnya{' '}
                <strong>Rp148.750</strong>) dan toko ingin membulatkannya menjadi{' '}
                <strong>Rp150.000</strong> agar mudah dibayar tunai. Buka menu{' '}
                <strong>Rekap Konsumen</strong> pada Mode Admin, lalu klik ikon{' '}
                <strong>Pensil</strong> di kolom Total Cashback. Anda juga bisa menekan{' '}
                <strong>Unduh Format Excel</strong> untuk mencetak laporan keuangan maupun lembar
                tanda tangan massal.
              </p>

              <GuideFigure
                figureNumber="Gambar 11"
                caption="Cara membulatkan nilai Total Cashback secara manual di menu Rekap Konsumen."
              >
                <div className="space-y-2 text-[10px]">
                  <div className="rounded border border-slate-200 bg-white p-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong className="text-slate-900 block">Ibu Siti Rahma (5 Faktur)</strong>
                      <span className="text-slate-500">Hitungan awal: Rp148.750</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded">
                        Rp150.000
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 text-white font-semibold">
                        <StepBadge n={1} /> <Pencil className="w-3 h-3 text-amber-300" /> Edit
                        Pembulatan
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600 bg-slate-50 p-1.5 rounded border border-slate-200">
                    <StepBadge n={2} />
                    <span>
                      Ketik angka bulat baru lalu klik <strong>Simpan</strong>. Tersedia tombol{' '}
                      <em>Reset</em> bila ingin kembali ke hitungan asli.
                    </span>
                  </div>
                </div>
              </GuideFigure>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 10 : BAB II - PENCAIRAN TUNAI, FOTO & TTD LAYAR PENUH
         * ================================================================= */}
        <BookPageShell
          pageNumber={10}
          runningSection="Bab II · Pencairan Tunai, Foto &amp; TTD Digital"
          storeName={effectiveCompanyName}
          visible={isExportingPdf || viewMode === 'all' || activeSheet === 10}
          isExportingPdf={isExportingPdf}
        >
          <div className="space-y-4">
            <article className="space-y-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.10
                </span>
                <span>Cara Pencairan Tunai, Foto Bukti &amp; Tanda Tangan Layar Penuh</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.68] text-justify">
                Menu <strong>Penerimaan Cashback</strong> dapat digunakan langsung oleh{' '}
                <strong>Petugas</strong> maupun <strong>Admin</strong> ketika pembeli datang
                mengambil uang tunai cashback. Cukup cari nama konsumen pada daftar{' '}
                <em>Siap Dicairkan</em>, klik tombol <strong>&ldquo;Proses Pencairan Tunai&rdquo;</strong>,
                lalu ikuti empat langkah mudah pada gambar di bawah ini:
              </p>

              <GuideFigure
                figureNumber="Gambar 12"
                caption="Empat langkah wajib saat mengisi jendela Pencairan Cashback Tunai."
              >
                <div className="rounded-lg border border-slate-300 bg-white overflow-hidden text-[10px]">
                  <div className="bg-slate-900 text-white px-3 py-1.5 flex items-center justify-between">
                    <span className="font-bold">Pencairan Cashback Tunai &mdash; CV Maju Jaya</span>
                    <span className="font-mono text-emerald-400 font-bold">Total: Rp250.000</span>
                  </div>
                  <div
                    className={`p-3 grid gap-2.5 ${
                      isExportingPdf ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2'
                    }`}
                  >
                    <div className="p-2 rounded border border-slate-200 bg-slate-50 space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <StepBadge n={1} /> Isi Nama Petugas Penyerah
                      </div>
                      <div className="bg-white border border-slate-300 rounded px-2 py-1 text-slate-700">
                        Petugas: <strong>Andi (Kasir)</strong>
                      </div>
                    </div>

                    <div className="p-2 rounded border border-slate-200 bg-slate-50 space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <StepBadge n={2} /> <Camera className="w-3 h-3 text-emerald-700" /> Foto
                        Bukti Serah Terima
                      </div>
                      <p className="text-slate-600">
                        Ambil foto via kamera HP atau pilih foto dari galeri saat uang diserahkan.
                      </p>
                    </div>

                    <div className="p-2 rounded border border-emerald-300 bg-emerald-50/50 space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <StepBadge n={3} /> <PenTool className="w-3 h-3 text-emerald-700" /> Tanda
                        Tangan Layar Penuh
                      </div>
                      <div className="h-9 bg-white border border-dashed border-emerald-400 rounded flex items-center justify-center italic text-slate-500">
                        Klik untuk membuka kanvas TTD layar penuh
                      </div>
                    </div>

                    <div className="p-2 rounded border border-slate-200 bg-slate-50 flex flex-col justify-between space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <StepBadge n={4} /> Selesaikan Transaksi
                      </div>
                      <div className="bg-emerald-600 text-white font-bold text-center py-1.5 rounded">
                        Konfirmasi &amp; Cairkan Tunai ✓
                      </div>
                    </div>
                  </div>
                </div>
              </GuideFigure>

              <p className="text-[11.5px] text-slate-600 leading-[1.65] text-justify bg-emerald-50/60 border border-emerald-200 rounded-lg p-2.5">
                <strong>Tips Praktis:</strong> Gunakan fitur tanda tangan layar penuh agar
                pelanggan lebih leluasa menggoreskan tanda tangan dengan jari maupun pena stylus di
                layar HP atau tablet. Setelah dikonfirmasi, status faktur otomatis berubah menjadi{' '}
                <em>Sudah Dicairkan (Lunas)</em>.
              </p>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 11 : BAB II - DOWNLOAD FOTO BUKTI & TANDA TERIMA 2 RANGKAP
         * ================================================================= */}
        <BookPageShell
          pageNumber={11}
          runningSection="Bab II · Unduh Foto Bukti &amp; Tanda Terima"
          storeName={effectiveCompanyName}
          visible={isExportingPdf || viewMode === 'all' || activeSheet === 11}
          isExportingPdf={isExportingPdf}
        >
          <div className="space-y-4">
            {/* 2.11 */}
            <article className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.11
                </span>
                <span>Cara Memperbesar &amp; Mengunduh Foto Bukti Serah Terima</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.65] text-justify">
                Pada daftar Penerimaan Cashback, foto bukti tampil bersih tanpa tombol unduh di
                pinggir gambar agar layar tetap rapi. Bila ingin menyimpan fotonya ke galeri HP atau
                komputer, <strong>klik foto bukti terlebih dahulu</strong> supaya terbuka besar di
                layar, lalu tekan tombol <strong>&ldquo;Unduh Foto&rdquo;</strong>.
              </p>

              <GuideFigure
                figureNumber="Gambar 13"
                caption="Klik gambar bukti untuk memperbesar terlebih dahulu sebelum mengunduh."
              >
                <div className="flex items-center justify-center gap-2 sm:gap-4 text-[10px]">
                  <div className="p-2 rounded border border-slate-200 bg-slate-50 text-center w-36">
                    <div className="h-12 bg-slate-200 rounded flex items-center justify-center mb-1 relative">
                      <Camera className="w-5 h-5 text-slate-500" />
                      <span className="absolute bottom-1 right-1 bg-slate-900/80 text-white px-1 rounded text-[8.5px]">
                        <ZoomIn className="w-2.5 h-2.5 inline" /> Klik
                      </span>
                    </div>
                    <strong className="text-slate-900">1. Klik Foto Bukti</strong>
                  </div>
                  <ArrowRight className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div className="p-2 rounded border border-emerald-300 bg-emerald-50 text-center w-44">
                    <div className="h-12 bg-slate-900 rounded flex flex-col items-center justify-center mb-1 text-white">
                      <span className="text-[9px] text-slate-300 mb-0.5">Pratinjau Penuh</span>
                      <span className="px-2 py-0.5 bg-emerald-500 text-slate-950 font-bold rounded text-[9px] inline-flex items-center gap-1">
                        <Download className="w-2.5 h-2.5" /> Unduh Foto
                      </span>
                    </div>
                    <strong className="text-slate-900">2. Klik Unduh Foto</strong>
                  </div>
                </div>
              </GuideFigure>
            </article>

            {/* 2.12 */}
            <article className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.12
                </span>
                <span>Cara Mencetak Tanda Terima Resmi 2 Rangkap</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.65] text-justify">
                Setelah pencairan selesai, klik tombol <strong>&ldquo;Tanda Terima Resmi&rdquo;</strong>.
                Sistem langsung menyiapkan dua salinan bukti pembayaran dalam satu lembar siap cetak:
                <strong> Rangkap 1 untuk Arsip Toko</strong> dan{' '}
                <strong>Rangkap 2 untuk Pegangan Konsumen</strong>, lengkap dengan kop perusahaan,
                rincian nominal rupiah, tanda tangan digital, serta foto serah terima.
              </p>

              <GuideFigure
                figureNumber="Gambar 14"
                caption="Susunan Tanda Terima Resmi 2 Rangkap dalam satu halaman siap cetak & potong."
              >
                <div className="space-y-1.5 text-[9.5px]">
                  <div className="p-2 rounded border border-slate-300 bg-white flex items-center justify-between">
                    <div>
                      <strong className="text-slate-900">RANGKAP 1 &mdash; ARSIP TOKO / KEUANGAN</strong>
                      <p className="text-slate-500">Logo Usaha &bull; Daftar Faktur &bull; Foto &bull; TTD Penerima</p>
                    </div>
                    <span className="px-1.5 py-0.5 bg-slate-900 text-white font-mono rounded">ARSIP</span>
                  </div>
                  <div className="border-t border-dashed border-slate-400 text-center text-[8.5px] font-mono text-slate-400">
                    - - - - - - - - - - Garis Potong Kertas - - - - - - - - - -
                  </div>
                  <div className="p-2 rounded border border-slate-300 bg-white flex items-center justify-between">
                    <div>
                      <strong className="text-slate-900">RANGKAP 2 &mdash; BUKTI KONSUMEN</strong>
                      <p className="text-slate-500">Logo Usaha &bull; Daftar Faktur &bull; Foto &bull; TTD Penerima</p>
                    </div>
                    <span className="px-1.5 py-0.5 bg-emerald-700 text-white font-mono rounded">KONSUMEN</span>
                  </div>
                </div>
              </GuideFigure>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 12 : BAB II - PENGAJUAN PEMBATALAN & ACC ADMIN
         * ================================================================= */}
        <BookPageShell
          pageNumber={12}
          runningSection="Bab II · Pengajuan &amp; ACC Pembatalan"
          storeName={effectiveCompanyName}
          visible={isExportingPdf || viewMode === 'all' || activeSheet === 12}
          isExportingPdf={isExportingPdf}
        >
          <div className="space-y-5">
            <article className="space-y-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.13
                </span>
                <span>Cara Mengajukan &amp; Menyetujui (ACC) Pembatalan Pencairan</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.7] text-justify">
                Bagaimana jika terjadi salah pilih konsumen atau uang batal diserahkan? Demi menjaga
                keamanan catatan keuangan, Petugas tidak bisa langsung menghapus status lunas secara
                sepihak, melainkan melalui alur persetujuan (ACC) yang aman dan rapi:
              </p>

              <ol className="list-decimal list-outside ml-5 space-y-1.5 text-[12px] text-slate-700 leading-[1.68] text-justify">
                <li>
                  <strong>Langkah Petugas (Ajukan Batal):</strong> Pada menu{' '}
                  <em>Penerimaan Cashback</em>, klik tombol <strong>&ldquo;Batalkan Pencairan&rdquo;</strong>{' '}
                  di kartu transaksi yang ingin dibatalkan. Kotak dialog akan tampil diam dan stabil
                  agar petugas bisa mengetik alasan pembatalan dengan nyaman, lalu tekan{' '}
                  <strong>Kirim Pengajuan</strong>.
                </li>
                <li>
                  <strong>Langkah Admin (Tinjau &amp; ACC):</strong> Admin menerima pemberitahuan di
                  lencana navigasi dan lonceng notifikasi. Klik tombol{' '}
                  <strong>&ldquo;Persetujuan Batal&rdquo;</strong>, baca alasan dari petugas, lalu
                  pilih <strong>Setujui (ACC Batal)</strong> atau <strong>Tolak</strong>.
                </li>
                <li>
                  <strong>Pemulihan Status:</strong> Begitu di-ACC Admin, status faktur konsumen
                  otomatis bisa dipulihkan kembali ke status <em>Siap Dicairkan</em>.
                </li>
              </ol>

              <GuideFigure
                figureNumber="Gambar 15"
                caption="Alur pengajuan pembatalan oleh Petugas hingga ACC Admin."
              >
                <div className="grid grid-cols-3 gap-2 items-stretch text-[10px]">
                  <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50/70 space-y-1">
                    <div className="font-bold text-amber-950 flex items-center gap-1">
                      <StepBadge n={1} /> Petugas Ajukan
                    </div>
                    <p className="text-slate-700">
                      Isi alasan pembatalan wajib (dialog stabil), lalu kirim ke Cloud.
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg border border-slate-300 bg-slate-900 text-white space-y-1">
                    <div className="font-bold text-emerald-300 flex items-center gap-1">
                      <StepBadge n={2} /> Admin Tinjau
                    </div>
                    <p className="text-slate-300">
                      Buka panel ACC Batal, periksa alasan, klik <strong>Setujui</strong> atau{' '}
                      <strong>Tolak</strong>.
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg border border-emerald-300 bg-emerald-50 space-y-1">
                    <div className="font-bold text-emerald-950 flex items-center gap-1">
                      <StepBadge n={3} /> Status Kembali
                    </div>
                    <p className="text-slate-700">
                      Faktur kembali menjadi <em>Siap Dicairkan</em> &amp; tercatat di log.
                    </p>
                  </div>
                </div>
              </GuideFigure>

              <div className="book-avoid-break p-3 rounded-lg border border-slate-200 bg-slate-50 text-[11.5px] text-slate-700 leading-relaxed text-justify">
                <strong>Catatan:</strong> Jika pembatalan dilakukan langsung saat Anda sudah masuk
                ke <strong>Mode Admin</strong>, pembatalan bisa langsung dieksekusi tanpa menunggu
                ACC pihak lain, namun riwayatnya tetap tercatat di Pusat Notifikasi.
              </div>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 13 : BAB II - NOTIFIKASI, BACKUP JSON & INSTALASI PWA
         * ================================================================= */}
        <BookPageShell
          pageNumber={13}
          runningSection="Bab II · Notifikasi, Backup &amp; Instalasi Aplikasi"
          storeName={effectiveCompanyName}
          visible={isExportingPdf || viewMode === 'all' || activeSheet === 13}
          isExportingPdf={isExportingPdf}
        >
          <div className="space-y-4">
            {/* 2.14 */}
            <article className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.14
                </span>
                <span>Pusat Notifikasi Real-Time &amp; Notifikasi Sistem Perangkat</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.65] text-justify">
                Setiap transaksi baru, pencairan cashback, edit nominal, maupun pengajuan pembatalan
                otomatis masuk ke <strong>Ikon Lonceng</strong> di pojok kanan atas layar. Klik ikon
                lonceng tersebut untuk melihat daftar lengkap riwayat notifikasi dan mengaktifkan{' '}
                <strong>Notifikasi Sistem Perangkat</strong> agar pemberitahuan transaksi muncul
                sebagai popup langsung di layar HP atau komputer Anda.
              </p>

              <GuideFigure
                figureNumber="Gambar 16"
                caption="Ikon Lonceng pojok kanan atas untuk melihat semua notifikasi & mengaktifkan popup perangkat."
              >
                <div
                  className={`grid gap-2.5 text-[10px] ${
                    isExportingPdf ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2'
                  }`}
                >
                  <div className="p-2 rounded border border-slate-200 bg-slate-50 flex items-center gap-2.5">
                    <div className="relative p-2 rounded-lg bg-slate-900 text-white shrink-0">
                      <Bell className="w-4 h-4 text-emerald-400" />
                      <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                        3
                      </span>
                    </div>
                    <div>
                      <strong className="text-slate-900 block">① Klik Lonceng Pojok Kanan Atas</strong>
                      <span className="text-slate-600">
                        Angka merah menandakan jumlah notifikasi transaksi baru.
                      </span>
                    </div>
                  </div>
                  <div className="p-2 rounded border border-emerald-200 bg-emerald-50/60 space-y-1">
                    <div className="font-bold text-emerald-950 flex items-center gap-1">
                      <StepBadge n={2} /> Aktifkan Notifikasi Perangkat
                    </div>
                    <p className="text-slate-700">
                      Nyalakan sakelar <strong>Izinkan Notifikasi Perangkat</strong> lalu klik{' '}
                      <em>Allow</em> pada popup browser.
                    </p>
                  </div>
                </div>
              </GuideFigure>
            </article>

            {/* 2.15 */}
            <article className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.15
                </span>
                <span>Backup Data (.JSON), Restore &amp; Instalasi Aplikasi (PWA)</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.65] text-justify">
                Di menu <strong>Pengaturan &rarr; Cloud &amp; Cadangan</strong>, Admin dapat
                mengunduh cadangan penuh seluruh data dalam format <code>.JSON</code> ke komputer
                dan memulihkannya (<em>Restore</em>) kapan saja. Selain itu, setelah membuka{' '}
                <strong className="font-mono">{APP_ACCESS_URL}</strong>, Anda dapat memasang
                CashbackPro menjadi aplikasi mandiri (PWA) di layar utama HP atau Desktop:
              </p>

              <div
                className={`grid gap-2.5 text-[11px] ${
                  isExportingPdf ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2'
                }`}
              >
                <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-emerald-700" /> Backup &amp; Restore JSON
                  </div>
                  <p className="text-slate-600 leading-snug text-justify">
                    Tekan <strong>Unduh Backup (.JSON)</strong> seminggu sekali sebagai arsip
                    cadangan di luar Cloud.
                  </p>
                </div>
                <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-emerald-700" /> Pasang di HP &amp; Laptop
                  </div>
                  <p className="text-slate-600 leading-snug text-justify">
                    <strong>Android/Chrome:</strong> Klik <em>Install Aplikasi</em>.{' '}
                    <strong>iPhone/Safari:</strong> Klik <em>Share &rarr; Add to Home Screen</em>.
                  </p>
                </div>
              </div>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 14 : BAB III - PENUTUP, TANYA JAWAB RINGKAS & KOLOFON
         * ================================================================= */}
        <BookPageShell
          pageNumber={14}
          runningSection="Bab III · Penutup &amp; Kolofon"
          storeName={effectiveCompanyName}
          visible={isExportingPdf || viewMode === 'all' || activeSheet === 14}
          isExportingPdf={isExportingPdf}
        >
          <div className="flex-1 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="pb-3 border-b-2 border-slate-900 text-center">
                <p className="font-mono text-xs uppercase tracking-[0.22em] text-emerald-700 font-bold">
                  Bab III &middot; Bagian Akhir
                </p>
                <h2 className="font-book-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
                  Penutup, Tips Cepat &amp; Kolofon
                </h2>
              </div>

              <div className="font-book-serif text-[12.5px] leading-[1.72] text-slate-800 space-y-2.5 text-justify">
                <p>
                  Demikian <strong>Buku Panduan Penggunaan Aplikasi CashbackPro</strong> ini disusun
                  untuk membantu pengelola, admin, dan petugas di{' '}
                  <strong>{effectiveCompanyName}</strong> menjalankan pelayanan cashback secara
                  cepat, akurat, dan transparan. Jika sewaktu-waktu koneksi internet melemah, data
                  tetap tersimpan sementara di perangkat dan akan tersinkronisasi otomatis ke Cloud
                  begitu jaringan kembali normal.
                </p>
              </div>

              {/* Quick FAQ / Troubleshooting */}
              <div className="book-avoid-break p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                  <HelpCircle className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Tanya Jawab Singkat (Kendala Umum &amp; Solusinya)</span>
                </h3>
                <div className="space-y-1.5 text-[11px] text-slate-700 leading-snug text-justify">
                  <p>
                    <strong>&bull; Tombol tambah faktur atau pengaturan tidak muncul?</strong>{' '}
                    Pastikan Anda sudah membuka <em>Mode Admin</em> memakai PIN melalui ikon gembok.
                  </p>
                  <p>
                    <strong>&bull; Ingin mengunduh foto bukti pencairan?</strong> Klik gambar bukti
                    di kartu penerimaan hingga terbuka besar, lalu tekan tombol <em>Unduh Foto</em>.
                  </p>
                  <p>
                    <strong>&bull; Lupa alamat membuka aplikasi di HP baru?</strong> Cukup buka
                    browser lalu ketik <span className="font-mono font-bold">{APP_ACCESS_URL}</span>.
                  </p>
                </div>
              </div>

              {/* Daily Checklist */}
              <div className="book-avoid-break p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Daftar Periksa Harian (SOP Ringkas)</span>
                </h3>
                <div
                  className={`grid gap-2 text-[11px] text-slate-700 leading-relaxed ${
                    isExportingPdf ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2'
                  }`}
                >
                  <div className="flex items-start gap-2 text-left">
                    <span className="font-mono text-emerald-700 font-bold shrink-0">[ &nbsp; ]</span>
                    <span>Input atau impor seluruh faktur transaksi harian sebelum tutup kasir.</span>
                  </div>
                  <div className="flex items-start gap-2 text-left">
                    <span className="font-mono text-emerald-700 font-bold shrink-0">[ &nbsp; ]</span>
                    <span>Sertakan foto bukti &amp; TTD layar penuh di setiap pencairan tunai.</span>
                  </div>
                  <div className="flex items-start gap-2 text-left">
                    <span className="font-mono text-emerald-700 font-bold shrink-0">[ &nbsp; ]</span>
                    <span>Cetak Tanda Terima 2 Rangkap &amp; cek ikon lonceng notifikasi.</span>
                  </div>
                  <div className="flex items-start gap-2 text-left">
                    <span className="font-mono text-emerald-700 font-bold shrink-0">[ &nbsp; ]</span>
                    <span>Unduh file cadangan .JSON secara berkala untuk keamanan ganda.</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Official Colophon Card */}
            <div className="border-2 border-slate-900 rounded-xl p-4 bg-slate-950 text-white book-avoid-break">
              <div
                className={`flex justify-between gap-4 ${
                  isExportingPdf
                    ? 'flex-row items-center'
                    : 'flex-col sm:flex-row print:flex-row sm:items-center print:items-center'
                }`}
              >
                <div className="space-y-1 text-left">
                  <div className="flex items-center gap-2 text-emerald-400">
                    <Code2 className="w-4 h-4 shrink-0" />
                    <span className="font-mono text-[10px] uppercase tracking-[0.22em] font-semibold">
                      Kolofon &amp; Kredit Pencipta Resmi
                    </span>
                  </div>
                  <h3 className="font-book-display text-2xl font-bold text-white">Denuda</h3>
                  <p className="text-xs font-semibold text-amber-300">
                    Penyusun Buku Panduan &amp; Developer Pencipta Aplikasi CashbackPro
                  </p>
                  <p className="text-[10.5px] text-slate-300 leading-relaxed max-w-md pt-0.5 text-justify">
                    Dirancang dengan dedikasi penuh untuk menghadirkan transparansi, kerapian
                    administrasi, serta kemudahan transaksi cashback bagi usaha modern.
                  </p>
                </div>

                <div
                  className={`space-y-1 shrink-0 ${
                    isExportingPdf
                      ? 'text-right border-l border-slate-800 pl-5'
                      : 'text-left sm:text-right print:text-right border-t sm:border-t-0 sm:border-l print:border-t-0 print:border-l border-slate-800 pt-3 sm:pt-0 sm:pl-5 print:pt-0 print:pl-5'
                  }`}
                >
                  <div
                    className={`flex items-center gap-1.5 text-slate-200 text-xs font-semibold ${
                      isExportingPdf ? 'justify-end' : 'sm:justify-end print:justify-end'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{effectiveCompanyName}</span>
                  </div>
                  <p className="text-[10.5px] font-mono text-emerald-300">{APP_ACCESS_URL}</p>
                  <p className="text-[11px] text-slate-400">Edisi Cetakan Tahun 2026</p>
                  <p className="font-mono text-[10.5px] text-emerald-400 pt-0.5">
                    Hak Cipta &copy; 2026 Denuda
                  </p>
                </div>
              </div>
            </div>
          </div>
        </BookPageShell>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
