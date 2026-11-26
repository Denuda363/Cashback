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

const TOTAL_PAGES = 12;

const TOC_ENTRIES: TocEntry[] = [
  { code: '00', title: 'Sampul Buku (Cover Resmi)', subtitle: 'Identitas Edisi, Penerbit & Penyusun', page: 1, level: 'front' },
  { code: 'i', title: 'Kata Pengantar', subtitle: 'Prakata & tujuan penyusunan panduan', page: 2, level: 'front' },
  { code: 'ii', title: 'Daftar Isi', subtitle: 'Peta bab dan indeks halaman cetak', page: 3, level: 'front' },

  { code: 'BAB I', title: 'Pengenalan Aplikasi CashbackPro', subtitle: 'Konsep, arsitektur & hak akses', page: 4, level: 'chapter' },
  { code: '1.1', title: 'Latar Belakang, Visi Transparansi & Ruang Lingkup', page: 4, level: 'section' },
  { code: '1.2', title: 'Enam Pilar Keunggulan Utama Sistem', page: 4, level: 'section' },
  { code: '1.3', title: 'Struktur Hak Akses & Keamanan Peran Pengguna', page: 5, level: 'section' },
  { code: '1.4', title: 'Peta Alur Kerja Operasional End-to-End', page: 5, level: 'section' },

  { code: 'BAB II', title: 'Cara Penggunaan Aplikasi', subtitle: 'Panduan operasional harian', page: 6, level: 'chapter' },
  { code: '2.1', title: 'Memulai, Berpindah Mode & Verifikasi PIN Admin / Super User', page: 6, level: 'section' },
  { code: '2.2', title: 'Pengaturan Aturan Cashback (Flat, Tiered, Min & Max Cap)', page: 6, level: 'section' },
  { code: '2.3', title: 'Personalisasi 10 Tema 3D, Navigasi, Gaya Jam & Profil Perusahaan', page: 6, level: 'section' },
  { code: '2.4', title: 'Master Data Konsumen, Impor & Sinkronisasi Real Anti-Duplikasi', page: 7, level: 'section' },
  { code: '2.5', title: 'Input Faktur Manual, Impor Excel (.xlsx) & Filter Tanggal Global', page: 7, level: 'section' },
  { code: '2.6', title: 'Dashboard Analitik & Peringkat 10 Besar Konsumen', page: 8, level: 'section' },
  { code: '2.7', title: 'Rekap Konsumen, Edit Manual / Pembulatan & Ekspor Excel', page: 8, level: 'section' },
  { code: '2.8', title: 'Prosedur Pencairan Tunai, Foto Bukti & Tanda Tangan Digital', page: 9, level: 'section' },
  { code: '2.9', title: 'Pratinjau Foto Bukti, Unduhan & Tanda Terima Resmi 2 Rangkap', page: 9, level: 'section' },
  { code: '2.10', title: 'Prosedur Pengajuan Pembatalan Pencairan oleh Petugas', page: 10, level: 'section' },
  { code: '2.11', title: 'Peninjauan & Persetujuan (ACC) Pembatalan oleh Admin', page: 10, level: 'section' },
  { code: '2.12', title: 'Notifikasi Transaksi Real-Time & Notifikasi Sistem Perangkat', page: 11, level: 'section' },
  { code: '2.13', title: 'Cloud Firestore, Backup JSON, Restore & Instalasi PWA Multi-OS', page: 11, level: 'section' },

  { code: 'BAB III', title: 'Penutup, Daftar Periksa Harian & Kolofon', subtitle: 'SOP ringkas, hak cipta & kredit', page: 12, level: 'back' },
];

const CHAPTER_SHORTCUTS = [
  { label: 'Cover', page: 1 },
  { label: 'Kata Pengantar', page: 2 },
  { label: 'Daftar Isi', page: 3 },
  { label: 'Pengenalan', page: 4 },
  { label: 'Cara Pakai', page: 6 },
  { label: 'Pencairan & ACC', page: 9 },
  { label: 'Notifikasi & PWA', page: 11 },
  { label: 'Penutup', page: 12 },
];

interface BookPageShellProps {
  pageNumber: number;
  runningSection: string;
  storeName: string;
  visible: boolean;
  children: React.ReactNode;
}

const BookPageShell: React.FC<BookPageShellProps> = ({
  pageNumber,
  runningSection,
  storeName,
  visible,
  children,
}) => {
  return (
    <section
      id={`book-page-${pageNumber}`}
      className={`book-sheet bg-white text-slate-900 w-full max-w-[210mm] min-h-[276mm] print:min-h-[270mm] mx-auto px-8 py-8 sm:px-12 sm:py-10 print:px-6 print:py-4 shadow-xl border border-slate-200 rounded-sm flex-col justify-between relative ${
        visible ? 'flex' : 'hidden print:flex'
      }`}
    >
      {/* Top Running Header */}
      <header className="pb-2.5 mb-5 print:mb-4 border-b border-slate-300 flex items-center justify-between gap-4 text-[10px] tracking-wider uppercase text-slate-500">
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
      <footer className="pt-2.5 mt-5 print:mt-4 border-t border-slate-300 flex items-center justify-between gap-4 text-[10px] text-slate-500">
        <span className="text-left">
          Panduan Resmi Aplikasi &middot; Penyusun &amp; Developer:{' '}
          <strong className="text-slate-800">Denuda</strong>
        </span>
        <span className="font-mono font-semibold text-slate-700 tabular-nums text-right shrink-0">
          Hal. {String(pageNumber).padStart(2, '0')} / {TOTAL_PAGES}
        </span>
      </footer>
    </section>
  );
};

export const PrintableGuideBookModal: React.FC<PrintableGuideBookModalProps> = ({
  isOpen,
  onClose,
  storeName,
  companyProfile,
  settings,
}) => {
  const [viewMode, setViewMode] = useState<'all' | 'single'>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [logoLoadError, setLogoLoadError] = useState<boolean>(false);

  const effectiveCompanyName = (companyProfile?.companyName || storeName || 'Mitra Niaga Utama').trim();
  const effectiveTagline =
    companyProfile?.tagline?.trim() || 'Program Apresiasi & Rekapitulasi Cashback Konsumen Resmi';
  const effectiveCityAddress =
    companyProfile?.address?.trim() || 'Dokumen Standar Operasional Internal & Layanan Konsumen';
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

  const handleJumpToPage = (pageNum: number) => {
    const safePage = Math.max(1, Math.min(TOTAL_PAGES, pageNum));
    setCurrentPage(safePage);
    if (viewMode === 'all') {
      const el = document.getElementById(`book-page-${safePage}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const handlePrintBook = () => {
    window.print();
  };

  const modalContent = (
    <div
      className="book-guide-print-root fixed inset-0 z-[70] bg-slate-900/85 backdrop-blur-sm flex flex-col overflow-hidden print:static print:bg-white print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label="Buku Panduan Penggunaan Aplikasi Format Cetak"
    >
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
                Buku Panduan Resmi CashbackPro (Format Cetak A4)
              </h2>
              <p className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                12 Halaman Lengkap &middot; Cover, Kata Pengantar, Daftar Isi, Materi &amp; Penutup &middot; Oleh Denuda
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

            {/* Print / Save PDF Button */}
            <button
              type="button"
              onClick={handlePrintBook}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-lg shadow-sm transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / Simpan PDF Buku</span>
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
                key={item.page}
                type="button"
                onClick={() => handleJumpToPage(item.page)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                  currentPage === item.page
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
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-1 text-slate-300 hover:text-white disabled:opacity-35"
                  title="Halaman Sebelumnya"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-slate-200 tabular-nums px-1">
                  Hal. {currentPage} / {TOTAL_PAGES}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= TOTAL_PAGES}
                  onClick={() => setCurrentPage((p) => Math.min(TOTAL_PAGES, p + 1))}
                  className="p-1 text-slate-300 hover:text-white disabled:opacity-35"
                  title="Halaman Berikutnya"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <span className="hidden md:inline text-[10px] text-slate-400">
              Tips Cetak: Pilih ukuran <strong className="text-slate-200">A4</strong> &amp; centang{' '}
              <strong className="text-slate-200">Grafis Latar Belakang</strong> agar Cover tercetak penuh.
            </span>
          </div>
        </div>
      </div>

      {/* Scrollable A4 Book Canvas */}
      <div className="flex-1 overflow-y-auto px-3 py-6 sm:px-6 sm:py-8 space-y-6 bg-slate-800/90 print:bg-white print:p-0 print:space-y-0 print:overflow-visible">
        {/* =================================================================
         * HALAMAN 1 : COVER RESMI (ARCHITECTURAL EDITORIAL DESIGN)
         * ================================================================= */}
        <section
          id="book-page-1"
          className={`book-sheet w-full max-w-[210mm] min-h-[276mm] print:min-h-[270mm] mx-auto shadow-2xl rounded-sm overflow-hidden flex-col justify-between relative text-white ${
            viewMode === 'all' || currentPage === 1 ? 'flex' : 'hidden print:flex'
          }`}
          style={{
            background:
              'linear-gradient(155deg, #071316 0%, #0b2220 44%, #0f172a 100%)',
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
              background:
                'linear-gradient(180deg, #10b981 0%, #fbbf24 48%, #059669 100%)',
            }}
          />

          {/* Top Editorial Metadata Band */}
          <div className="relative z-10 px-10 sm:px-14 print:px-12 pt-11 pb-5 flex items-center justify-between gap-4 border-b border-emerald-400/20">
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
          <div className="relative z-10 px-10 sm:px-14 print:px-12 my-auto py-8 text-center flex flex-col items-center">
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

            <h1 className="font-book-display text-4xl sm:text-5xl print:text-[44px] font-bold leading-[1.15] tracking-tight text-white">
              Buku Panduan
              <span className="block text-emerald-300 mt-1.5">
                Aplikasi CashbackPro
              </span>
            </h1>

            <p className="font-book-serif text-[15px] sm:text-base text-slate-200/95 leading-[1.75] mt-6 max-w-xl text-center">
              Pedoman lengkap pengelolaan program loyalitas, kalkulasi cashback otomatis, master
              data konsumen, pencairan tunai berbasis bukti foto serta tanda tangan digital, hingga
              pelaporan real-time lintas perangkat.
            </p>

            {/* Quick Highlight Matrix on Cover (Balanced Center Alignment) */}
            <div className="mt-9 w-full max-w-lg grid grid-cols-2 divide-x divide-white/15 border-t border-b border-white/15 py-4 text-center">
              <div className="px-4">
                <p className="text-[10px] font-mono uppercase tracking-widest text-emerald-300">
                  Cakupan Materi
                </p>
                <p className="text-xs sm:text-sm font-semibold text-white mt-1">
                  Pengenalan &amp; Tutorial Praktis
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
          <div className="relative z-10 px-10 sm:px-14 print:px-12 pb-9 pt-6 bg-slate-950/70 border-t border-amber-300/25">
            <div className="flex flex-col sm:flex-row print:flex-row sm:items-end print:items-end justify-between gap-4">
              <div className="text-left">
                <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-amber-300 mb-1">
                  Penyusun &amp; Developer Pencipta Aplikasi
                </p>
                <div className="flex items-center gap-2.5">
                  <span className="font-book-display text-2xl sm:text-3xl font-bold tracking-wide text-white">
                    DENUDA
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-mono uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                    Creator &amp; Lead Architect
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  {effectiveTagline}
                </p>
              </div>

              <div className="text-left sm:text-right print:text-right text-[11px] text-slate-300 space-y-0.5 max-w-[260px]">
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
         * HALAMAN 2 : KATA PENGANTAR
         * ================================================================= */}
        <BookPageShell
          pageNumber={2}
          runningSection="Kata Pengantar"
          storeName={effectiveCompanyName}
          visible={viewMode === 'all' || currentPage === 2}
        >
          <div className="flex-1 flex flex-col justify-between">
            <div>
              {/* Centered Formal Heading */}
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
                  beserta <em>Buku Panduan Penggunaan Resmi</em> ini dapat disusun dan disajikan
                  kepada seluruh pengelola usaha, pimpinan, administrator, serta petugas lapangan.
                </p>

                <p>
                  Pengelolaan program loyalitas dan pembagian cashback kepada konsumen menuntut
                  tingkat ketelitian, kecepatan pencatatan, serta akuntabilitas yang tinggi.
                  Kesalahan perhitungan nominal, pencatatan nama konsumen yang ganda, maupun
                  kurangnya bukti serah terima fisik sering kali menjadi kendala dalam operasional
                  toko dan perusahaan modern. Aplikasi <strong>CashbackPro</strong> dirancang secara
                  khusus untuk menjawab tantangan tersebut melalui otomatisasi kalkulasi,
                  sinkronisasi data nyata (<em>real</em>) secara langsung ke Cloud, sistem
                  persetujuan berjenjang, hingga pencetakan tanda terima resmi dua rangkap.
                </p>

                <p>
                  Buku panduan ini disusun secara sistematis mulai dari pengenalan arsitektur
                  dasar, pembagian peran (<em>Mode Petugas</em>, <em>Mode Admin</em>, dan{' '}
                  <em>Mode Super User</em>), prosedur harian penginputan faktur dan pengelolaan
                  master konsumen, tata cara pencairan tunai lengkap dengan dokumentasi foto serta
                  tanda tangan digital layar penuh, hingga pemanfaatan pusat notifikasi real-time
                  dan fitur cadangan data (<em>Backup &amp; Restore</em>).
                </p>

                <p>
                  Besar harapan penyusun agar buku ini dapat dicetak sebagai pegangan resmi di meja
                  operasional maupun administrasi, serta memudahkan setiap anggota tim dalam
                  menjalankan tugas secara tertib, transparan, dan profesional. Masukan yang bersifat
                  membangun senantiasa terbuka demi penyempurnaan sistem pada masa mendatang.
                </p>
              </div>
            </div>

            {/* Formal Signature & Authorship Block */}
            <div className="mt-8 pt-5 border-t border-slate-200 flex flex-col sm:flex-row print:flex-row sm:items-end print:items-end justify-between gap-6">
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

              <div className="text-left sm:text-right print:text-right min-w-[230px] shrink-0">
                <p className="text-xs text-slate-500">Indonesia, Edisi Tahun 2026</p>
                <p className="text-xs font-semibold text-slate-800 mt-0.5">
                  Penyusun &amp; Developer Pencipta Aplikasi,
                </p>
                <div className="my-3.5 h-10 flex items-center sm:justify-end print:justify-end">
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
         * HALAMAN 3 : DAFTAR ISI LENGKAP
         * ================================================================= */}
        <BookPageShell
          pageNumber={3}
          runningSection="Daftar Isi Lengkap"
          storeName={effectiveCompanyName}
          visible={viewMode === 'all' || currentPage === 3}
        >
          <div>
            {/* Centered Header */}
            <div className="mb-5 text-center">
              <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-emerald-700 font-semibold">
                Indeks Materi &amp; Navigasi Halaman
              </p>
              <h2 className="font-book-display text-3xl font-bold text-slate-900 mt-1">
                Daftar Isi
              </h2>
              <div className="w-20 h-0.5 bg-slate-900 mx-auto mt-3" />
            </div>

            <p className="text-xs text-slate-600 mb-4 text-center">
              Susunan bab dan subbab disusun berurutan sesuai penomoran halaman cetak A4.{' '}
              <span className="print:hidden text-emerald-700 font-medium">
                (Klik baris mana saja pada pratinjau layar untuk melompat ke halaman terkait.)
              </span>
            </p>

            <div className="space-y-1">
              {TOC_ENTRIES.map((entry, idx) => {
                const isChapter = entry.level === 'chapter' || entry.level === 'back';
                const isFront = entry.level === 'front';

                return (
                  <button
                    key={`${entry.code}-${idx}`}
                    type="button"
                    onClick={() => handleJumpToPage(entry.page)}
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
                      <span
                        className={
                          isChapter
                            ? 'text-[12px] tracking-tight'
                            : 'text-[11.5px]'
                        }
                      >
                        {entry.title}
                      </span>
                      {entry.subtitle && (
                        <span className="hidden sm:inline print:inline text-[10.5px] font-normal text-slate-500 ml-1.5">
                          &mdash; {entry.subtitle}
                        </span>
                      )}
                    </div>

                    <span className="flex-1 border-b border-dotted border-slate-400 min-w-[16px] mx-1.5" />

                    <span className="font-mono text-[11.5px] font-bold text-slate-900 tabular-nums shrink-0 text-right">
                      {String(entry.page).padStart(2, '0')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 4 : BAB I - PENGENALAN APLIKASI (BAGIAN 1)
         * ================================================================= */}
        <BookPageShell
          pageNumber={4}
          runningSection="Bab I · Pengenalan Aplikasi"
          storeName={effectiveCompanyName}
          visible={viewMode === 'all' || currentPage === 4}
        >
          <div className="space-y-5">
            {/* Centered Chapter Header */}
            <div className="pb-4 border-b-2 border-slate-900 text-center">
              <p className="font-mono text-xs uppercase tracking-[0.22em] text-emerald-700 font-bold">
                Bab I &middot; Materi Pengenalan
              </p>
              <h2 className="font-book-display text-3xl font-bold text-slate-900 mt-1">
                Pengenalan Aplikasi CashbackPro
              </h2>
            </div>

            {/* 1.1 */}
            <article className="space-y-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  1.1
                </span>
                <span>Latar Belakang, Visi Transparansi &amp; Ruang Lingkup</span>
              </h3>
              <p className="text-[12.5px] leading-[1.75] text-slate-700 text-justify">
                <strong>CashbackPro</strong> merupakan sistem aplikasi web modern yang mendukung
                instalasi aplikasi mandiri (PWA) serta sinkronisasi Cloud secara langsung (<em>real-time</em>).
                Aplikasi ini diciptakan oleh <strong>Denuda</strong> untuk membantu pelaku usaha,
                distributor, dan toko dalam mengelola program pembagian cashback, bonus parsel, serta
                rekapitulasi belanja pelanggan secara akurat, transparan, dan mudah diaudit.
              </p>
              <p className="text-[12.5px] leading-[1.75] text-slate-700 text-justify">
                Sistem ini hadir menggantikan pencatatan manual di kertas atau lembar kerja terpisah
                yang rawan kesalahan hitung, duplikasi nama konsumen, serta hilangnya bukti serah
                terima. Setiap transaksi yang tercatat langsung terhubung ke Master Data Konsumen
                dan terpantau secara bersamaan pada seluruh perangkat komputer, tablet, maupun ponsel
                pintar milik tim operasional.
              </p>
            </article>

            {/* 1.2 */}
            <article className="space-y-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  1.2
                </span>
                <span>Enam Pilar Keunggulan Utama Sistem</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3">
                {[
                  {
                    num: '01',
                    title: 'Kalkulasi Otomatis & Batas Min/Max',
                    desc: 'Mendukung skema Flat (%) maupun Tiered (bertingkat) yang dilengkapi batas minimal belanja, batas maksimal cashback per transaksi (Cap), syarat hak Parsel, dan aturan pembulatan otomatis.',
                  },
                  {
                    num: '02',
                    title: 'Master Konsumen Real Anti-Duplikasi',
                    desc: 'Setiap faktur baru atau hasil impor Excel otomatis mencocokkan identitas pelanggan dengan Master Data Konsumen, sehingga tidak ada data ganda maupun nomor telepon yang bercampur.',
                  },
                  {
                    num: '03',
                    title: 'Pencairan Tunai & Bukti Otentik',
                    desc: 'Proses serah terima tunai mewajibkan nama petugas penyerah, foto bukti penyerahan, serta tanda tangan digital layar penuh dari penerima untuk menjamin keabsahan transaksi.',
                  },
                  {
                    num: '04',
                    title: 'Tanda Terima Resmi 2 Rangkap',
                    desc: 'Sistem mencetak slip bukti pembayaran resmi dalam format 2 rangkap (Lembar Arsip Toko dan Lembar Konsumen) lengkap dengan kop perusahaan, logo, serta foto bukti.',
                  },
                  {
                    num: '05',
                    title: 'Notifikasi Transaksi & Sistem Perangkat',
                    desc: 'Setiap faktur baru, pencairan, pembatalan, hingga perubahan aturan tercatat pada Pusat Notifikasi di pojok kanan atas dan dapat memunculkan pemberitahuan langsung ke sistem perangkat.',
                  },
                  {
                    num: '06',
                    title: 'Cloud Real-Time, Backup JSON & PWA',
                    desc: 'Terhubung ke Cloud Firebase Firestore secara otomatis tanpa login yang rumit, dilengkapi ekspor Excel profesional, cadangan data JSON, serta dapat diinstal layaknya aplikasi mandiri.',
                  },
                ].map((pillar) => (
                  <div
                    key={pillar.num}
                    className="book-avoid-break p-3.5 rounded-lg border border-slate-200 bg-slate-50/70"
                  >
                    <div className="flex items-center gap-2 mb-1 text-left">
                      <span className="font-mono text-[11px] font-bold text-emerald-700">
                        {pillar.num}
                      </span>
                      <h4 className="text-xs font-bold text-slate-900">{pillar.title}</h4>
                    </div>
                    <p className="text-[11.5px] text-slate-600 leading-[1.65] text-justify">
                      {pillar.desc}
                    </p>
                  </div>
                ))}
              </div>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 5 : BAB I - PENGENALAN APLIKASI (BAGIAN 2)
         * ================================================================= */}
        <BookPageShell
          pageNumber={5}
          runningSection="Bab I · Pengenalan Aplikasi"
          storeName={effectiveCompanyName}
          visible={viewMode === 'all' || currentPage === 5}
        >
          <div className="space-y-6">
            {/* 1.3 */}
            <article className="space-y-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  1.3
                </span>
                <span>Struktur Hak Akses &amp; Keamanan Peran Pengguna</span>
              </h3>
              <p className="text-[12.5px] leading-[1.75] text-slate-700 text-justify">
                Untuk menjaga keamanan data keuangan namun tetap praktis digunakan oleh kasir maupun
                petugas lapangan, CashbackPro membagi kewenangan pengguna ke dalam tiga tingkatan
                sebagai berikut:
              </p>

              <div className="overflow-hidden border border-slate-300 rounded-lg">
                <table className="w-full border-collapse text-[11.5px]">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="py-2.5 px-3 font-bold text-left w-[20%]">Tingkat Peran</th>
                      <th className="py-2.5 px-3 font-bold text-left w-[26%]">Cara Akses</th>
                      <th className="py-2.5 px-3 font-bold text-left w-[54%]">
                        Wewenang &amp; Fitur Khusus
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr className="bg-white">
                      <td className="py-2.5 px-3 font-bold text-slate-900 align-top text-left">
                        Mode Petugas
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 align-top text-left leading-relaxed">
                        Terbuka langsung saat aplikasi dijalankan (mode bawaan aman).
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 leading-[1.65] text-justify">
                        Melakukan transaksi pencairan tunai, memotret bukti serah terima, mengambil
                        tanda tangan konsumen, mencetak Tanda Terima, melihat Dashboard serta Rekap
                        secara <em>Read-Only</em>, dan mengajukan permohonan pembatalan pencairan.
                      </td>
                    </tr>
                    <tr className="bg-slate-50/70">
                      <td className="py-2.5 px-3 font-bold text-emerald-800 align-top text-left">
                        Mode Admin
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 align-top text-left leading-relaxed">
                        Klik tombol Admin lalu masukkan PIN Admin yang berlaku.
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 leading-[1.65] text-justify">
                        Memiliki kendali penuh: menginput, mengubah, dan menghapus faktur; mengimpor
                        Excel; mengelola Master Konsumen; menyunting pembulatan total cashback;
                        menyetujui atau menolak (ACC) pengajuan batal petugas; mengatur aturan
                        cashback serta logo usaha; dan menjalankan Backup &amp; Restore.
                      </td>
                    </tr>
                    <tr className="bg-white">
                      <td className="py-2.5 px-3 font-bold text-amber-800 align-top text-left">
                        Mode Super User
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 align-top text-left leading-relaxed">
                        Masuk melalui panel Admin menggunakan PIN Super User khusus.
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 leading-[1.65] text-justify">
                        Memiliki seluruh hak Mode Admin ditambah{' '}
                        <strong>
                          visibilitas stempel waktu penginputan (tanggal dan jam detail)
                        </strong>{' '}
                        pada daftar faktur, master konsumen, struk digital, serta rekap audit
                        internal.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </article>

            {/* 1.4 */}
            <article className="space-y-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  1.4
                </span>
                <span>Peta Alur Kerja Operasional End-to-End</span>
              </h3>

              <div className="space-y-2.5">
                {[
                  {
                    step: 'TAHAP 1',
                    title: 'Konfigurasi Aturan & Master Konsumen',
                    detail:
                      'Admin menetapkan skema persentase (% Flat atau Tiered), minimal belanja, batas maksimal cashback, profil serta logo perusahaan, dan mendaftarkan pelanggan pada Master Data Konsumen.',
                  },
                  {
                    step: 'TAHAP 2',
                    title: 'Pencatatan Faktur & Sinkronisasi Otomatis',
                    detail:
                      'Faktur penjualan diinput secara manual atau diimpor massal melalui berkas Excel (.xlsx). Sistem otomatis menghitung nominal cashback dan menyelaraskan identitas pelanggan tanpa duplikasi.',
                  },
                  {
                    step: 'TAHAP 3',
                    title: 'Akumulasi Rekap, Pembulatan & Peringkat 10 Besar',
                    detail:
                      'Aplikasi menjumlahkan total belanja serta hak paket benefit tiap konsumen. Admin dapat melakukan edit manual pembulatan nilai cashback pada menu Rekap Konsumen apabila diperlukan.',
                  },
                  {
                    step: 'TAHAP 4',
                    title: 'Pencairan Tunai, Foto Bukti & Tanda Tangan Digital',
                    detail:
                      'Petugas menyerahkan uang tunai langsung kepada konsumen, melampirkan foto serah terima, merekam tanda tangan digital layar penuh, serta mencetak Tanda Terima Resmi 2 Rangkap.',
                  },
                  {
                    step: 'TAHAP 5',
                    title: 'Monitoring Notifikasi, ACC Batal & Cadangan Cloud',
                    detail:
                      'Seluruh aktivitas langsung memicu notifikasi real-time ke sistem perangkat, tersimpan aman ke Cloud Firestore, dan dapat diekspor ke Excel maupun dicadangkan ke berkas JSON kapan saja.',
                  },
                ].map((flow) => (
                  <div
                    key={flow.step}
                    className="book-avoid-break flex items-start gap-3 p-3 rounded-lg border border-slate-200 bg-white"
                  >
                    <span className="font-mono text-[10px] font-bold px-2 py-1 bg-emerald-700 text-white rounded shrink-0 mt-0.5">
                      {flow.step}
                    </span>
                    <div className="flex-1">
                      <h4 className="text-xs font-bold text-slate-900 text-left">{flow.title}</h4>
                      <p className="text-[11.5px] text-slate-600 leading-[1.65] mt-0.5 text-justify">
                        {flow.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 6 : BAB II - CARA PENGGUNAAN (MEMULAI & PENGATURAN)
         * ================================================================= */}
        <BookPageShell
          pageNumber={6}
          runningSection="Bab II · Cara Penggunaan Aplikasi"
          storeName={effectiveCompanyName}
          visible={viewMode === 'all' || currentPage === 6}
        >
          <div className="space-y-5">
            {/* Centered Chapter Header */}
            <div className="pb-3.5 border-b-2 border-slate-900 text-center">
              <p className="font-mono text-xs uppercase tracking-[0.22em] text-emerald-700 font-bold">
                Bab II &middot; Panduan Langkah demi Langkah
              </p>
              <h2 className="font-book-display text-3xl font-bold text-slate-900 mt-1">
                Cara Penggunaan Aplikasi
              </h2>
            </div>

            {/* 2.1 */}
            <article className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.1
                </span>
                <span>Memulai, Berpindah Mode &amp; Verifikasi PIN Admin / Super User</span>
              </h3>
              <ol className="list-decimal list-outside ml-5 space-y-1.5 text-[12px] text-slate-700 leading-[1.68] text-justify">
                <li>
                  Saat pertama kali dibuka, sistem berada pada <strong>Mode Petugas</strong> yang aman
                  untuk operasional pencairan tunai tanpa risiko perubahan data master.
                </li>
                <li>
                  Untuk masuk ke <strong>Mode Admin</strong>, tekan tombol{' '}
                  <em>&ldquo;Mode Admin / Masuk Admin&rdquo;</em> pada bilah navigasi atau footer,
                  kemudian masukkan <strong>PIN Admin</strong> yang berlaku (PIN dapat diubah di menu
                  Pengaturan).
                </li>
                <li>
                  Apabila verifikasi dilakukan menggunakan <strong>PIN Super User</strong>, sistem
                  otomatis mengaktifkan penampil audit <em>tanggal dan jam penginputan</em> pada
                  seluruh daftar transaksi serta struk digital.
                </li>
                <li>
                  Untuk kembali ke Mode Petugas setelah selesai menyunting data, klik tombol{' '}
                  <em>&ldquo;Kunci / Pindah ke Petugas&rdquo;</em> di area status peran.
                </li>
              </ol>
            </article>

            {/* 2.2 */}
            <article className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.2
                </span>
                <span>Pengaturan Aturan Cashback (Flat, Tiered, Min &amp; Max Cap)</span>
              </h3>
              <p className="text-[12px] text-slate-700 leading-[1.68] text-justify">
                Buka menu <strong>Pengaturan</strong> (ikon roda gigi pada Mode Admin). Jendela
                Pengaturan dilengkapi tombol kontrol bergaya desktop—yakni{' '}
                <strong>Minimize</strong>, <strong>Maximize / Layar Penuh</strong>, dan{' '}
                <strong>Tutup</strong>—untuk kenyamanan kerja di berbagai ukuran layar.
              </p>
              <ul className="list-disc list-outside ml-5 space-y-1.5 text-[12px] text-slate-700 leading-[1.68] text-justify">
                <li>
                  <strong>Skema Persentase:</strong> Pilih <em>Flat (%)</em> untuk satu tarif seragam
                  bagi seluruh nota, atau <em>Tiered</em> untuk persentase bertingkat sesuai nilai
                  belanja.
                </li>
                <li>
                  <strong>Batas Minimal &amp; Maksimal (Min / Max):</strong> Isi kolom{' '}
                  <em>Minimal Belanja</em> (transaksi di bawah batas tersebut bernilai cashback Rp0)
                  serta aktifkan <em>Batas Maksimal Cashback per Transaksi</em> apabila ingin
                  membatasi pagu maksimum pencairan setiap faktur.
                </li>
                <li>
                  <strong>Syarat Parsel &amp; Pembulatan:</strong> Tentukan batas belanja minimum
                  untuk hak paket Parsel dan pilih mode pembulatan bawaan (Tepat, Kelipatan Rp100,
                  atau Kelipatan Rp1.000).
                </li>
              </ul>
            </article>

            {/* 2.3 */}
            <article className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.3
                </span>
                <span>Personalisasi 10 Tema 3D, Navigasi, Gaya Jam &amp; Profil Perusahaan</span>
              </h3>
              <ul className="list-disc list-outside ml-5 space-y-1.5 text-[12px] text-slate-700 leading-[1.68] text-justify">
                <li>
                  <strong>Posisi Navigasi:</strong> Pilih tata letak menu di{' '}
                  <em>Samping (Sidebar)</em> untuk layar besar, <em>Atas (Top Bar)</em>, atau{' '}
                  <em>Bawah (Dock Jempol)</em> khusus penggunaan ponsel.
                </li>
                <li>
                  <strong>10 Tema Tampilan 3D &amp; Gaya Jam:</strong> Pilih suasana visual dari 10
                  tema 3D interaktif serta gaya penunjuk jam langsung (<em>Chronograph</em>,{' '}
                  <em>Minimalis</em>, dan lainnya).
                </li>
                <li>
                  <strong>Tab Profil Perusahaan / Toko:</strong> Unggah berkas{' '}
                  <strong>Logo Usaha</strong> (PNG/JPG), isi nama perusahaan, slogan, alamat
                  lengkap, nomor telepon, dan nama penanggung jawab agar tampil resmi pada Tanda
                  Terima serta sampul buku panduan.
                </li>
              </ul>
              {settings && (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md text-[11px] text-slate-700 font-mono text-center">
                  Konfigurasi Aktif: Skema{' '}
                  {settings.mode === 'flat' ? `${settings.flatPercentage}% Flat` : 'Tiered'} &middot;{' '}
                  Min. Belanja Rp{(settings.minPurchaseAmount || 0).toLocaleString('id-ID')} &middot;{' '}
                  Max Cap{' '}
                  {settings.maxCashbackPerTransaction
                    ? `Rp${settings.maxCashbackPerTransaction.toLocaleString('id-ID')}`
                    : 'Tanpa Batas'}
                </div>
              )}
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 7 : BAB II - MASTER KONSUMEN & PENGELOLAAN FAKTUR
         * ================================================================= */}
        <BookPageShell
          pageNumber={7}
          runningSection="Bab II · Master Konsumen &amp; Faktur"
          storeName={effectiveCompanyName}
          visible={viewMode === 'all' || currentPage === 7}
        >
          <div className="space-y-6">
            {/* 2.4 */}
            <article className="space-y-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.4
                </span>
                <span>Master Data Konsumen, Impor &amp; Sinkronisasi Real Anti-Duplikasi</span>
              </h3>
              <p className="text-[12.5px] text-slate-700 leading-[1.75] text-justify">
                Menu <strong>Master Konsumen</strong> menyimpan buku induk pelanggan resmi lengkap
                dengan kode pelanggan otomatis, nomor WhatsApp/telepon yang valid, alamat, serta
                status keaktifan.
              </p>
              <ol className="list-decimal list-outside ml-5 space-y-1.5 text-[12px] text-slate-700 leading-[1.68] text-justify">
                <li>
                  <strong>Tambah Satuan atau Impor Excel:</strong> Admin dapat menekan tombol{' '}
                  <em>&ldquo;Tambah Konsumen&rdquo;</em> untuk mendaftarkan pelanggan baru satu per
                  satu, atau menggunakan fitur <em>&ldquo;Impor Excel&rdquo;</em> untuk memasukkan
                  ratusan daftar pelanggan sekaligus.
                </li>
                <li>
                  <strong>Rekonsiliasi &amp; Anti-Duplikasi Otomatis:</strong> Sistem secara cerdas
                  menyamakan variasi penulisan huruf kapital maupun spasi ganda pada nama pelanggan,
                  serta menggabungkan data faktur yang merujuk kepada konsumen yang sama agar data
                  tetap bersih dan nyata (<em>real</em>).
                </li>
                <li>
                  <strong>Sinkronkan dengan Faktur:</strong> Gunakan tombol{' '}
                  <em>&ldquo;Sinkronkan Data&rdquo;</em> kapan saja apabila ingin menyelaraskan
                  ulang nama atau nomor telepon dari riwayat faktur ke Master Konsumen.
                </li>
              </ol>
            </article>

            {/* 2.5 */}
            <article className="space-y-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.5
                </span>
                <span>Input Faktur Manual, Impor Excel (.xlsx) &amp; Filter Tanggal Global</span>
              </h3>
              <p className="text-[12.5px] text-slate-700 leading-[1.75] text-justify">
                Seluruh transaksi penjualan yang berhak mendapatkan cashback dikelola secara terpusat
                pada menu <strong>Rekap Faktur</strong>:
              </p>
              <div className="space-y-2.5">
                <div className="book-avoid-break p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                  <h4 className="text-xs font-bold text-slate-900 mb-1 text-left">
                    A. Pencatatan Faktur Baru Secara Manual
                  </h4>
                  <p className="text-[11.5px] text-slate-600 leading-[1.68] text-justify">
                    Klik <strong>&ldquo;+ Input Faktur&rdquo;</strong>, pilih atau ketik nama
                    konsumen (tersedia saran otomatis dari Master Konsumen), masukkan Nomor Faktur,
                    tanggal transaksi, kategori barang, dan Nominal Belanja. Nilai cashback langsung
                    terhitung otomatis serta dapat disesuaikan hak paketnya.
                  </p>
                </div>

                <div className="book-avoid-break p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                  <h4 className="text-xs font-bold text-slate-900 mb-1 text-left">
                    B. Impor Faktur Massal dari Berkas Excel (.xlsx)
                  </h4>
                  <p className="text-[11.5px] text-slate-600 leading-[1.68] text-justify">
                    Klik <strong>&ldquo;Import Excel&rdquo;</strong>, unduh templat apabila belum
                    memiliki format kolom, kemudian unggah berkas <code>.xlsx</code> Anda. Sistem
                    menampilkan pratinjau validasi tiap baris sebelum disimpan ke Cloud agar tidak
                    terdapat nomor faktur kembar maupun nominal yang keliru.
                  </p>
                </div>

                <div className="book-avoid-break p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                  <h4 className="text-xs font-bold text-slate-900 mb-1 text-left">
                    C. Filter Rentang Tanggal Global &amp; Tombol Cepat &ldquo;Hari Ini&rdquo;
                  </h4>
                  <p className="text-[11.5px] text-slate-600 leading-[1.68] text-justify">
                    Bilah penyaring tanggal di bagian atas aplikasi berlaku serentak untuk menu{' '}
                    <em>Dashboard, 10 Besar, Rekap Faktur, Rekap Konsumen,</em> dan{' '}
                    <em>Penerimaan Cashback</em>. Anda juga dapat mengklik kartu tanggal pada banner
                    jam hidup di pojok atas untuk menyaring transaksi khusus{' '}
                    <strong>Hari Ini</strong> dalam satu ketukan.
                  </p>
                </div>
              </div>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 8 : BAB II - DASHBOARD, 10 BESAR & REKAP KONSUMEN
         * ================================================================= */}
        <BookPageShell
          pageNumber={8}
          runningSection="Bab II · Dashboard, 10 Besar &amp; Rekap"
          storeName={effectiveCompanyName}
          visible={viewMode === 'all' || currentPage === 8}
        >
          <div className="space-y-6">
            {/* 2.6 */}
            <article className="space-y-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.6
                </span>
                <span>Dashboard Analitik &amp; Peringkat 10 Besar Konsumen</span>
              </h3>
              <ul className="list-disc list-outside ml-5 space-y-1.5 text-[12px] text-slate-700 leading-[1.68] text-justify">
                <li>
                  <strong>Dashboard Analitik:</strong> Menyajikan ringkasan total omset belanja,
                  akumulasi kewajiban cashback, nominal yang sudah dicairkan, sisa dana siap cair,
                  grafik perkembangan bulanan, serta rasio status pencairan.
                </li>
                <li>
                  <strong>Papan Peringkat 10 Besar (Top 10 Leaderboard):</strong> Menampilkan 10
                  pelanggan dengan total nilai belanja tertinggi secara transparan (tanpa tampilan
                  label tier, sehingga pembacaan berfokus pada omset, nominal cashback, jumlah
                  transaksi, serta hak paket benefit seperti Parsel).
                </li>
                <li>
                  Klik nama konsumen pada daftar 10 Besar untuk menelusuri seluruh rincian faktur
                  milik konsumen tersebut secara instan.
                </li>
              </ul>
            </article>

            {/* 2.7 */}
            <article className="space-y-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.7
                </span>
                <span>Rekap Konsumen, Edit Manual / Pembulatan &amp; Ekspor Excel</span>
              </h3>
              <p className="text-[12.5px] text-slate-700 leading-[1.75] text-justify">
                Menu <strong>Rekap Konsumen</strong> merangkum total belanja dan total cashback per
                pelanggan dari seluruh faktur yang dimilikinya.
              </p>

              <div className="book-avoid-break p-4 rounded-lg border border-emerald-200 bg-emerald-50/60 space-y-2">
                <h4 className="text-xs font-bold text-emerald-950 flex items-center gap-1.5 text-left">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Cara Melakukan Edit Manual / Pembulatan Total Cashback Konsumen</span>
                </h4>
                <ol className="list-decimal list-outside ml-5 space-y-1.5 text-[11.5px] text-emerald-950/90 leading-[1.65] text-justify">
                  <li>
                    Masuk ke <strong>Mode Admin</strong> lalu buka menu <strong>Rekap Konsumen</strong>.
                  </li>
                  <li>
                    Pada baris konsumen yang ingin disesuaikan nominalnya (misalnya pembulatan dari
                    Rp148.750 menjadi Rp150.000), klik ikon <strong>Edit / Pensil</strong> tepat di
                    kolom <em>Total Cashback</em>.
                  </li>
                  <li>
                    Masukkan nominal bulat yang disepakati, lalu simpan. Tersedia pula tombol{' '}
                    <em>Reset ke Otomatis</em> kapan pun ingin mengembalikan nilai ke kalkulasi
                    faktur asli.
                  </li>
                  <li>
                    Nilai hasil pembulatan tersebut otomatis digunakan sebagai nominal resmi saat
                    pencairan tunai dan tercetak pada Tanda Terima.
                  </li>
                </ol>
              </div>

              <div className="book-avoid-break p-3.5 rounded-lg border border-slate-200 bg-slate-50">
                <h4 className="text-xs font-bold text-slate-900 mb-1 text-left">
                  Ekspor Laporan &amp; Format Tanda Terima Excel (.xlsx)
                </h4>
                <p className="text-[11.5px] text-slate-600 leading-[1.68] text-justify">
                  Klik tombol <strong>&ldquo;Unduh Format Excel&rdquo;</strong> untuk memilih laporan
                  rekapitulasi lengkap multi-sheet (Ringkasan, Rekap Konsumen, Detail Faktur, 10
                  Besar) maupun lembar cetak tanda tangan massal siap arsip.
                </p>
              </div>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 9 : BAB II - PENCAIRAN TUNAI, FOTO & TANDA TERIMA 2 RANGKAP
         * ================================================================= */}
        <BookPageShell
          pageNumber={9}
          runningSection="Bab II · Pencairan &amp; Tanda Terima"
          storeName={effectiveCompanyName}
          visible={viewMode === 'all' || currentPage === 9}
        >
          <div className="space-y-6">
            {/* 2.8 */}
            <article className="space-y-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.8
                </span>
                <span>Prosedur Pencairan Cashback Tunai, Foto Bukti &amp; Tanda Tangan</span>
              </h3>
              <p className="text-[12.5px] text-slate-700 leading-[1.75] text-justify">
                Halaman <strong>Penerimaan Cashback</strong> merupakan ruang kerja utama bagi{' '}
                <em>Petugas</em> dan <em>Admin</em> saat menyerahkan uang tunai kepada konsumen.
              </p>

              <ol className="list-decimal list-outside ml-5 space-y-1.5 text-[12px] text-slate-700 leading-[1.68] text-justify">
                <li>
                  Cari nama konsumen pada daftar berstatus <em>Siap Dicairkan</em>, kemudian klik
                  tombol <strong>&ldquo;Proses Pencairan Tunai&rdquo;</strong>.
                </li>
                <li>
                  Masukkan <strong>Nama Petugas Penyerah</strong> serta catatan tambahan apabila ada
                  (misalnya nama wakil penerima jika pengambilan dikuasakan).
                </li>
                <li>
                  <strong>Dokumentasi Foto Bukti:</strong> Ambil foto langsung melalui kamera
                  perangkat atau unggah gambar dari galeri saat serah terima uang berlangsung. Sistem
                  otomatis mengompresi foto agar ringan disimpan di Cloud.
                </li>
                <li>
                  <strong>Tanda Tangan Digital Layar Penuh:</strong> Klik area papan tanda tangan
                  untuk membuka mode layar penuh agar konsumen dapat menandatangani dengan leluasa
                  dan rapi menggunakan jari atau stylus, lalu tekan <em>Simpan Tanda Tangan</em>.
                </li>
                <li>
                  Periksa ringkasan nominal, lalu klik{' '}
                  <strong>&ldquo;Konfirmasi &amp; Cairkan Tunai&rdquo;</strong>. Status faktur
                  konsumen otomatis berubah menjadi <em>Sudah Dicairkan (Lunas)</em>.
                </li>
              </ol>
            </article>

            {/* 2.9 */}
            <article className="space-y-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.9
                </span>
                <span>Melihat / Mengunduh Foto Bukti &amp; Cetak Tanda Terima 2 Rangkap</span>
              </h3>

              <div className="grid grid-cols-1 gap-3">
                <div className="book-avoid-break p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                  <h4 className="text-xs font-bold text-slate-900 mb-1 text-left">
                    Pratinjau &amp; Unduh Foto Bukti Serah Terima
                  </h4>
                  <p className="text-[11.5px] text-slate-600 leading-[1.68] text-justify">
                    Pada kartu atau daftar riwayat pencairan, gambar bukti serah terima ditampilkan
                    secara bersih tanpa ikon unduh di pinggir foto. Untuk mengunduh foto ke perangkat,{' '}
                    <strong>klik foto bukti terlebih dahulu</strong> agar terbuka pada tampilan yang
                    diperbesar (<em>Lightbox</em>), lalu gunakan tombol <strong>Unduh Foto</strong>{' '}
                    di dalam tampilan pratinjau tersebut.
                  </p>
                </div>

                <div className="book-avoid-break p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                  <h4 className="text-xs font-bold text-slate-900 mb-1 text-left">
                    Mencetak Tanda Terima Resmi 2 Rangkap
                  </h4>
                  <p className="text-[11.5px] text-slate-600 leading-[1.68] text-justify">
                    Setelah transaksi berstatus <em>Lunas</em>, tekan tombol{' '}
                    <strong>&ldquo;Tanda Terima Resmi&rdquo;</strong>. Sistem menyusun dokumen cetak
                    siap potong menjadi dua rangkap identik: <strong>Rangkap 1 (Arsip Toko/Keuangan)</strong>{' '}
                    dan <strong>Rangkap 2 (Bukti Konsumen)</strong> lengkap dengan logo perusahaan,
                    rincian faktur, nominal rupiah, tanda tangan digital, serta foto dokumentasi.
                  </p>
                </div>
              </div>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 10 : BAB II - PEMBATALAN PENCAIRAN & ACC ADMIN
         * ================================================================= */}
        <BookPageShell
          pageNumber={10}
          runningSection="Bab II · Pengajuan &amp; ACC Pembatalan"
          storeName={effectiveCompanyName}
          visible={viewMode === 'all' || currentPage === 10}
        >
          <div className="space-y-6">
            {/* 2.10 */}
            <article className="space-y-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.10
                </span>
                <span>Prosedur Pengajuan Pembatalan Pencairan oleh Petugas</span>
              </h3>
              <p className="text-[12.5px] text-slate-700 leading-[1.75] text-justify">
                Apabila terjadi kekeliruan saat mencairkan dana (misalnya salah pilih nama konsumen
                atau pencairan ditunda), pembatalan tidak dapat langsung menghapus riwayat begitu
                saja demi keamanan audit. Petugas wajib mengikuti prosedur pengajuan berjenjang:
              </p>
              <ol className="list-decimal list-outside ml-5 space-y-1.5 text-[12px] text-slate-700 leading-[1.68] text-justify">
                <li>
                  Buka menu <strong>Penerimaan Cashback</strong> dan pilih transaksi yang sudah
                  berstatus <em>Sudah Dicairkan</em>.
                </li>
                <li>
                  Klik tombol <strong>&ldquo;Batalkan Pencairan / Ajukan Batal&rdquo;</strong>.
                  Dialog konfirmasi terbuka dengan posisi stabil sehingga petugas dapat mengetik
                  secara nyaman.
                </li>
                <li>
                  Tuliskan <strong>Alasan Pembatalan</strong> secara jelas dan lengkap (wajib diisi),
                  kemudian kirim permohonan.
                </li>
                <li>
                  Permintaan langsung tersinkronisasi ke Cloud Firestore dan memicu notifikasi ke
                  Admin untuk ditinjau.
                </li>
              </ol>
            </article>

            {/* 2.11 */}
            <article className="space-y-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.11
                </span>
                <span>Peninjauan &amp; Persetujuan (ACC) Pembatalan oleh Admin</span>
              </h3>
              <ol className="list-decimal list-outside ml-5 space-y-1.5 text-[12px] text-slate-700 leading-[1.68] text-justify">
                <li>
                  Admin akan melihat lencana jumlah pengajuan tertunda pada bilah navigasi maupun
                  melalui <strong>Pusat Notifikasi</strong>. Klik tombol atau notifikasi tersebut
                  untuk membuka panel <em>Persetujuan Pembatalan Pencairan</em>.
                </li>
                <li>
                  Periksa detail konsumen, nominal cashback, nama pemohon, serta alasan pembatalan
                  yang diajukan petugas.
                </li>
                <li>
                  Pilih <strong>&ldquo;Setujui (ACC Batal)&rdquo;</strong> apabila alasan valid,
                  atau pilih <strong>&ldquo;Tolak Permohonan&rdquo;</strong> dengan catatan penolakan
                  apabila pencairan tetap dinyatakan sah.
                </li>
                <li>
                  Setelah disetujui (ACC), Admin atau Petugas dapat mengeksekusi pemulihan status
                  sehingga seluruh faktur konsumen kembali ke status <em>Siap Dicairkan</em> dengan
                  riwayat pembatalan yang tercatat rapi.
                </li>
              </ol>

              <div className="book-avoid-break p-3.5 rounded-lg border border-amber-200 bg-amber-50/70 text-[11.5px] text-amber-950 leading-[1.68] text-justify">
                <strong>Catatan Audit:</strong> Jika Admin sendiri yang melakukan pembatalan
                langsung dari Mode Admin, pembatalan tereksekusi seketika setelah konfirmasi dan
                tetap tercatat pada log notifikasi transaksi agar pimpinan dapat memantau setiap
                perubahan status.
              </div>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 11 : BAB II - NOTIFIKASI, BACKUP & INSTALASI PWA
         * ================================================================= */}
        <BookPageShell
          pageNumber={11}
          runningSection="Bab II · Notifikasi, Backup &amp; PWA"
          storeName={effectiveCompanyName}
          visible={viewMode === 'all' || currentPage === 11}
        >
          <div className="space-y-6">
            {/* 2.12 */}
            <article className="space-y-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.12
                </span>
                <span>Notifikasi Transaksi Real-Time &amp; Notifikasi Sistem Perangkat</span>
              </h3>
              <p className="text-[12.5px] text-slate-700 leading-[1.75] text-justify">
                Setiap aktivitas penting—seperti faktur baru, impor massal, pencairan cashback
                tunai, pengajuan serta ACC pembatalan, edit pembulatan nominal, hingga perubahan
                aturan—otomatis menciptakan catatan notifikasi yang tersinkronisasi antarperangkat.
              </p>
              <ul className="list-disc list-outside ml-5 space-y-1.5 text-[12px] text-slate-700 leading-[1.68] text-justify">
                <li>
                  <strong>Ikon Lonceng Pojok Kanan Atas:</strong> Menampilkan angka jumlah notifikasi
                  yang belum dibaca. Klik ikon lonceng untuk membuka <em>Pusat Notifikasi</em>,
                  menandai sudah dibaca, menghapus log lama, atau langsung melompat ke halaman
                  terkait.
                </li>
                <li>
                  <strong>Notifikasi Sistem Perangkat (OS Alert):</strong> Di dalam Pusat
                  Notifikasi, aktifkan sakelar <em>Notifikasi Sistem Perangkat</em> dan klik tombol{' '}
                  <strong>&ldquo;Izinkan Notifikasi&rdquo;</strong> pada peramban. Setelah aktif,
                  transaksi baru dari perangkat kasir atau admin lain akan muncul sebagai banner
                  pemberitahuan di Windows, macOS, Android, maupun layar kunci ponsel.
                </li>
              </ul>
            </article>

            {/* 2.13 */}
            <article className="space-y-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 text-left">
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-900 text-white rounded shrink-0">
                  2.13
                </span>
                <span>Cloud Firestore, Backup JSON, Restore &amp; Instalasi PWA</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3">
                <div className="book-avoid-break p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                  <h4 className="text-xs font-bold text-slate-900 mb-1.5 text-left">
                    Cadangan Data (.JSON) &amp; Pemulihan
                  </h4>
                  <p className="text-[11.5px] text-slate-600 leading-[1.68] text-justify">
                    Buka menu <strong>Pengaturan &rarr; Cloud &amp; Cadangan</strong>. Klik{' '}
                    <em>&ldquo;Unduh Backup Lengkap (.JSON)&rdquo;</em> secara berkala (misalnya
                    setiap akhir pekan) untuk menyimpan salinan seluruh faktur, master konsumen,
                    serta aturan ke penyimpanan perangkat. Gunakan tombol{' '}
                    <em>&ldquo;Pulihkan Data (Restore)&rdquo;</em> bila suatu saat perlu
                    mengembalikan kondisi data dari berkas cadangan.
                  </p>
                </div>

                <div className="book-avoid-break p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                  <h4 className="text-xs font-bold text-slate-900 mb-1.5 text-left">
                    Pemasangan Aplikasi Mandiri (PWA)
                  </h4>
                  <p className="text-[11.5px] text-slate-600 leading-[1.68] text-justify mb-1.5">
                    CashbackPro mendukung <em>Progressive Web App</em> lintas sistem operasi:
                  </p>
                  <ul className="list-disc list-outside ml-4 space-y-1 text-[11.5px] text-slate-600 leading-[1.6] text-justify">
                    <li>
                      <strong>Android / Windows Chrome / Edge:</strong> Klik tombol{' '}
                      <em>&ldquo;Install Aplikasi&rdquo;</em> pada menu atau ikon instal di bilah
                      alamat.
                    </li>
                    <li>
                      <strong>iPhone / iPad (Safari):</strong> Tekan ikon{' '}
                      <em>Bagikan (Share) &rarr; Tambah ke Layar Utama (Add to Home Screen)</em>.
                    </li>
                  </ul>
                </div>
              </div>
            </article>
          </div>
        </BookPageShell>

        {/* =================================================================
         * HALAMAN 12 : PENUTUP, CHECKLIST HARIAN & KOLOFON RESMI DENUDA
         * ================================================================= */}
        <BookPageShell
          pageNumber={12}
          runningSection="Bab III · Penutup &amp; Kolofon"
          storeName={effectiveCompanyName}
          visible={viewMode === 'all' || currentPage === 12}
        >
          <div className="flex-1 flex flex-col justify-between space-y-5">
            <div className="space-y-5">
              {/* Centered Chapter Header */}
              <div className="pb-3.5 border-b-2 border-slate-900 text-center">
                <p className="font-mono text-xs uppercase tracking-[0.22em] text-emerald-700 font-bold">
                  Bab III &middot; Bagian Akhir
                </p>
                <h2 className="font-book-display text-3xl font-bold text-slate-900 mt-1">
                  Penutup &amp; Kolofon
                </h2>
              </div>

              <div className="font-book-serif text-[13px] leading-[1.82] text-slate-800 space-y-3.5 text-justify">
                <p>
                  Demikian <strong>Buku Panduan Penggunaan Aplikasi CashbackPro</strong> ini disusun
                  sebagai pedoman kerja resmi bagi pengelola, administrator, dan petugas operasional
                  di lingkungan <strong>{effectiveCompanyName}</strong>. Dengan penerapan prosedur
                  yang disiplin—mulai dari pencatatan faktur yang tertib, verifikasi identitas
                  master konsumen, hingga pencairan tunai disertai dokumentasi foto serta tanda
                  tangan digital—diharapkan seluruh hak pelanggan dapat tersalurkan secara tepat
                  sasaran, cepat, dan terpercaya.
                </p>
                <p>
                  Apabila terjadi kendala jaringan sementara, aplikasi tetap menyimpan data pada
                  memori perangkat dan akan menyelaraskan ulang ke Cloud Firestore begitu koneksi
                  internet pulih kembali. Lakukan pengunduhan cadangan data <code>.JSON</code>{' '}
                  secara rutin sebagai langkah pengamanan ganda terbaik bagi arsip keuangan
                  perusahaan Anda.
                </p>
              </div>

              {/* Checklist Operasional Ringkas */}
              <div className="book-avoid-break p-4 rounded-xl border border-slate-200 bg-slate-50">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-2.5 flex items-center justify-center sm:justify-start print:justify-start gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Daftar Periksa Operasional Harian (SOP Ringkas)</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-2.5 text-[11.5px] text-slate-700 leading-relaxed">
                  <div className="flex items-start gap-2 text-left">
                    <span className="font-mono text-emerald-700 font-bold shrink-0">[ &nbsp; ]</span>
                    <span>Pastikan indikator Cloud Firestore aktif dan tanggal perangkat akurat.</span>
                  </div>
                  <div className="flex items-start gap-2 text-left">
                    <span className="font-mono text-emerald-700 font-bold shrink-0">[ &nbsp; ]</span>
                    <span>Input atau impor seluruh faktur transaksi harian sebelum tutup kasir.</span>
                  </div>
                  <div className="flex items-start gap-2 text-left">
                    <span className="font-mono text-emerald-700 font-bold shrink-0">[ &nbsp; ]</span>
                    <span>Sertakan foto serah terima dan TTD layar penuh di setiap pencairan tunai.</span>
                  </div>
                  <div className="flex items-start gap-2 text-left">
                    <span className="font-mono text-emerald-700 font-bold shrink-0">[ &nbsp; ]</span>
                    <span>Cetak Tanda Terima 2 Rangkap dan periksa lonceng notifikasi sebelum selesai.</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Official Colophon Card */}
            <div className="border-2 border-slate-900 rounded-xl p-5 bg-slate-950 text-white book-avoid-break">
              <div className="flex flex-col sm:flex-row print:flex-row sm:items-center print:items-center justify-between gap-4">
                <div className="space-y-1.5 text-left">
                  <div className="flex items-center gap-2 text-emerald-400">
                    <Code2 className="w-4 h-4 shrink-0" />
                    <span className="font-mono text-[10px] uppercase tracking-[0.22em] font-semibold">
                      Kolofon &amp; Kredit Pencipta Resmi
                    </span>
                  </div>
                  <h3 className="font-book-display text-2xl font-bold text-white">
                    Denuda
                  </h3>
                  <p className="text-xs font-semibold text-amber-300">
                    Penyusun Buku Panduan &amp; Developer Pencipta Aplikasi CashbackPro
                  </p>
                  <p className="text-[11px] text-slate-300 leading-relaxed max-w-md pt-1 text-justify">
                    Dirancang dan dibangun dengan dedikasi penuh untuk menghadirkan transparansi,
                    kerapian administrasi, serta kemudahan transaksi cashback bagi usaha modern.
                  </p>
                </div>

                <div className="text-left sm:text-right print:text-right border-t sm:border-t-0 sm:border-l print:border-t-0 print:border-l border-slate-800 pt-3 sm:pt-0 sm:pl-5 print:pt-0 print:pl-5 space-y-1 shrink-0">
                  <div className="flex items-center sm:justify-end print:justify-end gap-1.5 text-slate-200 text-xs font-semibold">
                    <Building2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{effectiveCompanyName}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">Edisi Cetakan Tahun 2026</p>
                  <p className="font-mono text-[10.5px] text-emerald-400 pt-1">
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
