import { getWeek3DailyReport, week3Enabled, week3JakartaDate } from '../services/week3';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
  Wallet,
  Receipt,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  PieChart,
  Search,
  ChevronLeft,
  ChevronRight,
  Download,
  CheckCircle2,
  Eye,
  Store,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useTransactionStore } from '../hooks/useTransactionStore';
import { useOutletStore } from '../hooks/useOutletStore';
import {
  TransactionRecord,
  ExpenseRecord,
  PaymentAccountType,
  isCompletedTransaction,
} from '../data/transactionStore';
import {
  isActiveExpense,
  getTransactionCashInflow,
  getTransactionProductSales,
  isWithinHalfOpenInterval,
} from '../utils/operationalMetrics';
import { NewExpenseModal } from '../components/modals/NewExpenseModal';
import { ExpenseDetailModal } from '../components/modals/ExpenseDetailModal';
import { ReceiptDetailModal } from '../components/modals/ReceiptDetailModal';
import { AccountDetailModal, SelectedAccountType } from '../components/modals/AccountDetailModal';
import { ExportReportModal } from '../components/modals/ExportReportModal';
import { CustomDropdown } from '../components/common/CustomDropdown';
import { useToast } from '../contexts/ToastContext';
import {
  FinanceControlBar,
  FinancePeriodMode,
  MONTH_NAMES,
  calculateDateRange,
  parseDateBoundary,
  isOutletMatch,
  toLocalDateString,
} from '../components/keuangan/FinanceControlBar';
import {
  computeRupiahAxisScale,
  formatIndonesianDateFull,
  formatRupiahFull,
  ID_MONTH_NAMES,
  ID_MONTH_NAMES_SHORT,
} from '../utils/chartUtils';

export { isOutletMatch, parseDateBoundary };

type LedgerTypeFilter = 'semua' | 'pemasukan' | 'pengeluaran';

interface UnifiedLedgerItem {
  id: string;
  type: 'pemasukan' | 'pengeluaran';
  date: string;
  title: string;
  subtitle?: string;
  outlet: string;
  category: string;
  account: PaymentAccountType | 'non_kas';
  amount: number;
  status: string;
  rawTx?: TransactionRecord;
  rawExp?: ExpenseRecord;
}

// Custom Tooltip for Chart
const CustomChartTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const point = payload[0]?.payload;
    const pemasukan = payload.find((p: any) => p.dataKey === 'pemasukan')?.value || 0;
    const pengeluaran = payload.find((p: any) => p.dataKey === 'pengeluaran')?.value || 0;
    const net = pemasukan - pengeluaran;
    const titleLabel = point?.tooltipDate || label;

    return (
      <div className="bg-white text-[#1C1635] p-3 rounded-2xl shadow-xl border border-slate-200/80 text-xs font-jakarta min-w-[215px] pointer-events-none z-50">
        <div className="pb-1.5 border-b border-slate-100 mb-2 font-bold text-[#1C1635]">
          {titleLabel}
        </div>
        <div className="space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500">Total Pemasukan:</span>
            <span className="font-bold text-[#6C47FF] tabular-nums">
              {formatRupiahFull(pemasukan)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500">Total Pengeluaran:</span>
            <span className="font-bold text-rose-500 tabular-nums">
              {formatRupiahFull(pengeluaran)}
            </span>
          </div>
          <div className="pt-1 mt-0.5 border-t border-slate-100 flex items-center justify-between gap-3 font-bold">
            <span className="text-slate-700">Arus Kas Bersih:</span>
            <span className={`tabular-nums ${net >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
              {net > 0 ? `+${formatRupiahFull(net)}` : formatRupiahFull(net)}
            </span>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

export const KeuanganPage: React.FC = () => {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const ledgerSectionRef = useRef<HTMLDivElement>(null);

  const { transactions, expenses, accounts, totalBalance } = useTransactionStore();
  const {
    activeOutletId,
    activeOutletName,
  } = useOutletStore();

  useEffect(() => {
    setCurrentPage(1);
  }, [activeOutletId]);

  // 2. Filter Periode Mode (Default: 'bulan')
  const [periodMode, setPeriodMode] = useState<FinancePeriodMode>('bulan');

  // State untuk Bulan & Tahun
  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());

  // State untuk Custom Date Range
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const curr = new Date();
    return toLocalDateString(new Date(curr.getFullYear(), curr.getMonth(), 1));
  });
  const [customEndDate, setCustomEndDate] = useState<string>(() => {
    return toLocalDateString(new Date());
  });

  const liveDay = week3Enabled && activeOutletId === 'all'
    ? periodMode === 'hari_ini' ? week3JakartaDate()
      : periodMode === 'kemarin' ? week3JakartaDate(-1)
      : periodMode === 'custom' && customStartDate === customEndDate ? customStartDate : null
    : null;
  const [liveReport, setLiveReport] = useState<Awaited<ReturnType<typeof getWeek3DailyReport>> | null>(null);
  useEffect(() => {
    setLiveReport(null);
    if (!liveDay) return;
    let current = true;
    void getWeek3DailyReport(liveDay)
      .then((data) => { if (current) setLiveReport(data); })
      .catch(() => { if (current) setLiveReport(null); });
    return () => { current = false; };
  }, [liveDay]);
  const reportValue = (field: 'totalIncome' | 'totalExpense' | 'netProfit', original: number) => {
    if (!liveDay) return `Rp ${original.toLocaleString('id-ID')}`;
    if (liveReport?.date !== liveDay || !liveReport.hasTransactions) return 'Belum tersedia';
    return `Rp ${liveReport[field].toLocaleString('id-ID')}`;
  };

  // Table Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<LedgerTypeFilter>('semua');
  const [accountFilter, setAccountFilter] = useState<string>('semua');
  const [categoryFilter, setCategoryFilter] = useState<string>('semua');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Apply filter & scroll state when navigated from Dashboard (via query params or router state)
  useEffect(() => {
    const navState = (location.state as {
      fromDashboardExpenses?: boolean;
      typeFilter?: LedgerTypeFilter;
      categoryFilter?: string;
      periodMode?: FinancePeriodMode;
      selectedMonth?: number;
      selectedYear?: number;
      customStartDate?: string;
      customEndDate?: string;
      scrollToLedger?: boolean;
    } | null) || null;

    const paramType = searchParams.get('type') as LedgerTypeFilter | null;
    const paramCategory = searchParams.get('category');
    const paramPeriodMode = searchParams.get('periodMode') as FinancePeriodMode | null;
    const paramMonth = searchParams.get('month');
    const paramYear = searchParams.get('year');
    const paramStart = searchParams.get('startDate');
    const paramEnd = searchParams.get('endDate');
    const paramScroll = searchParams.get('scroll');

    const hasFilterNavigation = Boolean(
      navState?.fromDashboardExpenses || paramType || paramCategory || paramPeriodMode || paramStart || paramEnd
    );
    if (!hasFilterNavigation) return;

    const validPeriodModes: FinancePeriodMode[] = ['hari_ini', 'kemarin', 'bulan', 'tahun', 'custom'];
    const targetMode = navState?.periodMode || paramPeriodMode;
    if (targetMode && validPeriodModes.includes(targetMode)) {
      setPeriodMode(targetMode);
    } else if (paramStart || paramEnd) {
      setPeriodMode('custom');
    }

    const targetMonth = navState?.selectedMonth ?? (paramMonth !== null ? Number(paramMonth) : undefined);
    if (typeof targetMonth === 'number' && !Number.isNaN(targetMonth) && targetMonth >= 0 && targetMonth <= 11) {
      setSelectedMonth(targetMonth);
    }

    const targetYear = navState?.selectedYear ?? (paramYear !== null ? Number(paramYear) : undefined);
    if (typeof targetYear === 'number' && !Number.isNaN(targetYear) && targetYear >= 2024 && targetYear <= 2040) {
      setSelectedYear(targetYear);
    }

    const targetStart = navState?.customStartDate || paramStart;
    if (targetStart) setCustomStartDate(targetStart);

    const targetEnd = navState?.customEndDate || paramEnd;
    if (targetEnd) setCustomEndDate(targetEnd);

    const targetType = navState?.typeFilter || paramType;
    if (targetType === 'semua' || targetType === 'pemasukan' || targetType === 'pengeluaran') {
      setTypeFilter(targetType);
    }

    const targetCategory = navState?.categoryFilter || paramCategory;
    if (targetCategory) {
      setCategoryFilter(targetCategory);
    }

    setCurrentPage(1);

    if (navState?.scrollToLedger || paramScroll === 'riwayat') {
      const timer = setTimeout(() => {
        ledgerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [location.state, searchParams]);

  // Modals State
  const [isNewExpenseOpen, setIsNewExpenseOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [selectedAccountForModal, setSelectedAccountForModal] = useState<SelectedAccountType | null>(null);
  const [selectedTxForReceipt, setSelectedTxForReceipt] = useState<TransactionRecord | null>(null);
  const [selectedExpenseForDetail, setSelectedExpenseForDetail] = useState<ExpenseRecord | null>(null);
  const { showToast } = useToast();

  // Helper date range calculation from periodMode
  const dateRange = useMemo(() => {
    return calculateDateRange(periodMode, selectedMonth, selectedYear, customStartDate, customEndDate);
  }, [periodMode, selectedMonth, selectedYear, customStartDate, customEndDate]);

  // 1. Filtered completed transactions within date range & outlet
  const periodCompletedTransactions = useMemo(() => {
    const rangeEndExclusive = new Date(dateRange.end.getTime() + 1);
    return transactions.filter((t) => {
      if (!isCompletedTransaction(t.status)) return false;
      const d = new Date(t.createdAt);
      if (!isWithinHalfOpenInterval(d, dateRange.start, rangeEndExclusive)) return false;
      return isOutletMatch(t.outlet, activeOutletName);
    });
  }, [transactions, dateRange, activeOutletName]);

  // 2. Filtered active expenses within date range & outlet
  const periodActiveExpenses = useMemo(() => {
    const rangeEndExclusive = new Date(dateRange.end.getTime() + 1);
    return expenses.filter((e) => {
      if (!isActiveExpense(e)) return false;
      const d = new Date(e.date);
      if (!isWithinHalfOpenInterval(d, dateRange.start, rangeEndExclusive)) return false;
      return isOutletMatch(e.outlet, activeOutletName);
    });
  }, [expenses, dateRange, activeOutletName]);

  // 1. Total Pembayaran Pelanggan & Pemisahan Penjualan Produk vs Ongkir
  const totalRevenue = useMemo(() => {
    return periodCompletedTransactions.reduce((acc, t) => acc + t.totalAmount, 0);
  }, [periodCompletedTransactions]);

  const totalProductSales = useMemo(() => {
    return periodCompletedTransactions.reduce((acc, t) => acc + getTransactionProductSales(t), 0);
  }, [periodCompletedTransactions]);

  const totalExtraFees = useMemo(() => {
    return periodCompletedTransactions.reduce((acc, t) => acc + Math.max(0, t.extraFee || 0), 0);
  }, [periodCompletedTransactions]);

  // 2. Total Pengeluaran
  const totalExpense = useMemo(() => {
    return periodActiveExpenses.reduce((acc, e) => acc + e.amount, 0);
  }, [periodActiveExpenses]);

  // 3. Keuntungan Bersih (Net Profit) berbasis Penjualan Produk (tidak termasuk ongkir)
  // Pencegahan double counting: Pembelian Bahan Baku & Kemasan tidak dihitung 2x
  const totalHpp = useMemo(() => {
    return periodCompletedTransactions.reduce((acc, t) => acc + (t.totalHpp || 0), 0);
  }, [periodCompletedTransactions]);

  const totalGrossProfit = totalProductSales - totalHpp;

  const totalNonHppExpense = useMemo(() => {
    return periodActiveExpenses
      .filter((e) => e.category !== 'Bahan Baku' && e.category !== 'Kemasan')
      .reduce((acc, e) => acc + e.amount, 0);
  }, [periodActiveExpenses]);

  // Laba setelah biaya operasional = Gross Profit Produk + Pendapatan Ongkir (operasional lainnya) - Beban Operasional (termasuk bensin/parkir aktual)
  const netProfit = totalGrossProfit + totalExtraFees - totalNonHppExpense;

  // Chart Data (Real aggregated daily/hourly/monthly data across period, strictly filtered by outlet)
  const performanceChartData = useMemo(() => {
    const points: {
      dateStr: string;
      label: string;
      tooltipDate: string;
      pemasukan: number;
      pengeluaran: number;
      net: number;
    }[] = [];

    // Filter base transactions and expenses by outlet first
    const outletTxs = transactions
      .filter((t) => isCompletedTransaction(t.status))
      .filter((t) => isOutletMatch(t.outlet, activeOutletName));

    const outletExps = expenses
      .filter((e) => isActiveExpense(e))
      .filter((e) => isOutletMatch(e.outlet, activeOutletName));

    // A. Hari Ini atau Kemarin: Tampilkan interval jam operasional
    if (periodMode === 'hari_ini' || periodMode === 'kemarin') {
      const hours = [
        { label: '06:00', rangeText: '00:00–06:00 WIB', startH: 0, endH: 6 },
        { label: '09:00', rangeText: '06:00–09:00 WIB', startH: 6, endH: 9 },
        { label: '12:00', rangeText: '09:00–12:00 WIB', startH: 9, endH: 12 },
        { label: '15:00', rangeText: '12:00–15:00 WIB', startH: 12, endH: 15 },
        { label: '18:00', rangeText: '15:00–18:00 WIB', startH: 15, endH: 18 },
        { label: '21:00', rangeText: '18:00–21:00 WIB', startH: 18, endH: 21 },
        { label: '24:00', rangeText: '21:00–23:59 WIB', startH: 21, endH: 24 },
      ];

      const targetDay = new Date(dateRange.start);
      const y = targetDay.getFullYear();
      const m = targetDay.getMonth();
      const d = targetDay.getDate();
      const fullDayLabel = formatIndonesianDateFull(toLocalDateString(targetDay));
      hours.forEach((slot) => {
        const slotStart = new Date(y, m, d, slot.startH, 0, 0, 0);
        const slotEndExclusive =
          slot.endH === 24
            ? new Date(y, m, d + 1, 0, 0, 0, 0)
            : new Date(y, m, d, slot.endH, 0, 0, 0);

        const slotPemasukan = outletTxs
          .filter((t) =>
            isWithinHalfOpenInterval(new Date(t.createdAt), slotStart, slotEndExclusive)
          )
          .reduce((sum, t) => sum + getTransactionCashInflow(t), 0);

        const slotPengeluaran = outletExps
          .filter((e) =>
            isWithinHalfOpenInterval(new Date(e.date), slotStart, slotEndExclusive)
          )
          .reduce((sum, e) => sum + e.amount, 0);

        points.push({
          dateStr: slot.label,
          label: slot.label,
          tooltipDate: `Waktu: ${slot.rangeText} (${fullDayLabel})`,
          pemasukan: slotPemasukan,
          pengeluaran: slotPengeluaran,
          net: slotPemasukan - slotPengeluaran,
        });
      });

      return points;
    }

    // B. Tahun: Tampilkan 12 titik bulan (Jan - Des)
    if (periodMode === 'tahun') {
      for (let mIdx = 0; mIdx < 12; mIdx++) {
        const mStart = new Date(selectedYear, mIdx, 1, 0, 0, 0, 0);
        const mEndExclusive = new Date(selectedYear, mIdx + 1, 1, 0, 0, 0, 0);

        const mPemasukan = outletTxs
          .filter((t) =>
            isWithinHalfOpenInterval(new Date(t.createdAt), mStart, mEndExclusive)
          )
          .reduce((sum, t) => sum + getTransactionCashInflow(t), 0);

        const mPengeluaran = outletExps
          .filter((e) =>
            isWithinHalfOpenInterval(new Date(e.date), mStart, mEndExclusive)
          )
          .reduce((sum, e) => sum + e.amount, 0);

        points.push({
          dateStr: `${selectedYear}-${String(mIdx + 1).padStart(2, '0')}`,
          label: ID_MONTH_NAMES_SHORT[mIdx],
          tooltipDate: `Bulan: ${ID_MONTH_NAMES[mIdx]} ${selectedYear}`,
          pemasukan: mPemasukan,
          pengeluaran: mPengeluaran,
          net: mPemasukan - mPengeluaran,
        });
      }

      return points;
    }

    // C. Bulan atau Custom Range
    const startDate = new Date(dateRange.start);
    const endDate = new Date(dateRange.end);
    const diffMs = endDate.getTime() - startDate.getTime();
    const diffDays = Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)));

    if (diffDays <= 31) {
      for (let i = 0; i <= diffDays; i++) {
        const d = new Date(startDate);
        d.setDate(d.getDate() + i);
        if (d > endDate) break;

        const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
        const endExclusive = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);

        const dayPemasukan = outletTxs
          .filter((t) =>
            isWithinHalfOpenInterval(new Date(t.createdAt), startOfDay, endExclusive)
          )
          .reduce((sum, t) => sum + getTransactionCashInflow(t), 0);

        const dayPengeluaran = outletExps
          .filter((e) =>
            isWithinHalfOpenInterval(new Date(e.date), startOfDay, endExclusive)
          )
          .reduce((sum, e) => sum + e.amount, 0);

        const localStr = toLocalDateString(d);

        points.push({
          dateStr: localStr,
          label: `${d.getDate()} ${ID_MONTH_NAMES_SHORT[d.getMonth()]}`,
          tooltipDate: `Tanggal: ${formatIndonesianDateFull(localStr)}`,
          pemasukan: dayPemasukan,
          pengeluaran: dayPengeluaran,
          net: dayPemasukan - dayPengeluaran,
        });
      }
    } else {
      // If range > 31 days (custom), group intervals smoothly (max 12 intervals)
      const stepDays = Math.ceil(diffDays / 12);
      for (let i = 0; i < diffDays; i += stepDays) {
        const dStart = new Date(startDate);
        dStart.setDate(dStart.getDate() + i);
        const dEnd = new Date(dStart);
        dEnd.setDate(dEnd.getDate() + stepDays - 1);
        if (dEnd > endDate) {
          dEnd.setTime(endDate.getTime());
        }

        const wStart = new Date(dStart.getFullYear(), dStart.getMonth(), dStart.getDate(), 0, 0, 0, 0);
        const wEndExclusive = new Date(dEnd.getFullYear(), dEnd.getMonth(), dEnd.getDate() + 1, 0, 0, 0, 0);

        const slotPemasukan = outletTxs
          .filter((t) =>
            isWithinHalfOpenInterval(new Date(t.createdAt), wStart, wEndExclusive)
          )
          .reduce((sum, t) => sum + getTransactionCashInflow(t), 0);

        const slotPengeluaran = outletExps
          .filter((e) =>
            isWithinHalfOpenInterval(new Date(e.date), wStart, wEndExclusive)
          )
          .reduce((sum, e) => sum + e.amount, 0);

        const startLocal = toLocalDateString(dStart);
        const endLocal = toLocalDateString(dEnd);

        points.push({
          dateStr: startLocal,
          label: `${dStart.getDate()} ${ID_MONTH_NAMES_SHORT[dStart.getMonth()]}`,
          tooltipDate: `Periode: ${formatIndonesianDateFull(startLocal)} – ${formatIndonesianDateFull(endLocal)}`,
          pemasukan: slotPemasukan,
          pengeluaran: slotPengeluaran,
          net: slotPemasukan - slotPengeluaran,
        });
      }
    }

    return points;
  }, [transactions, expenses, dateRange, periodMode, selectedYear, activeOutletName]);

  const keuanganYAxisScale = useMemo(() => {
    const maxVal = performanceChartData.reduce(
      (max, d) => Math.max(max, d.pemasukan, d.pengeluaran),
      0
    );
    return computeRupiahAxisScale(maxVal);
  }, [performanceChartData]);

  const keuanganXAxisLabel =
    periodMode === 'hari_ini' || periodMode === 'kemarin'
      ? 'Jam Operasional (WIB)'
      : periodMode === 'tahun'
      ? `Bulan (${selectedYear})`
      : 'Tanggal';

  // Unified Ledger List (Filtered by Date and Outlet)
  const unifiedLedger = useMemo<UnifiedLedgerItem[]>(() => {
    const list: UnifiedLedgerItem[] = [];

    periodCompletedTransactions.forEach((tx) => {
      list.push({
        id: tx.id,
        type: 'pemasukan',
        date: tx.payment?.confirmedAt || tx.createdAt,
        title: `Penjualan ${tx.code}`,
        subtitle: tx.customerName || tx.itemsSummary,
        outlet: tx.outlet || 'Warung Pusat Rumah',
        category: tx.channelCategory || 'Offline Store',
        account: tx.totalAmount === 0 ? 'non_kas' : (tx.payment?.account || 'kas_tunai'),
        amount: tx.totalAmount,
        status: tx.status,
        rawTx: tx,
      });
    });

    periodActiveExpenses.forEach((exp) => {
      list.push({
        id: exp.id,
        type: 'pengeluaran',
        date: exp.date,
        title: exp.title,
        subtitle: `${exp.pic} · ${exp.category}`,
        outlet: exp.outlet || 'Warung Pusat Rumah',
        category: exp.category,
        account: exp.paymentAccount,
        amount: exp.amount,
        status: exp.status,
        rawExp: exp,
      });
    });

    list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return list;
  }, [periodCompletedTransactions, periodActiveExpenses]);

  // Filtered Ledger Table (Search, Type, Account, Category)
  const filteredLedger = useMemo(() => {
    return unifiedLedger.filter((item) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchTitle = item.title.toLowerCase().includes(query);
        const matchSubtitle = (item.subtitle || '').toLowerCase().includes(query);
        const matchCategory = item.category.toLowerCase().includes(query);
        const matchOutlet = item.outlet.toLowerCase().includes(query);
        if (!matchTitle && !matchSubtitle && !matchCategory && !matchOutlet) return false;
      }

      if (typeFilter !== 'semua' && item.type !== typeFilter) return false;
      if (accountFilter !== 'semua' && item.account !== accountFilter) return false;
      if (categoryFilter !== 'semua' && item.category !== categoryFilter) return false;

      return true;
    });
  }, [unifiedLedger, searchQuery, typeFilter, accountFilter, categoryFilter]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredLedger.length / itemsPerPage));
  const paginatedLedger = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredLedger.slice(start, start + itemsPerPage);
  }, [filteredLedger, currentPage]);

  const handleRowAction = (item: UnifiedLedgerItem) => {
    if (item.type === 'pemasukan' && item.rawTx) {
      setSelectedTxForReceipt(item.rawTx);
    } else if (item.type === 'pengeluaran' && item.rawExp) {
      setSelectedExpenseForDetail(item.rawExp);
    }
  };

  const formatDateTime = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="w-full flex flex-col gap-4 sm:gap-5 pb-10 font-jakarta">
      {/* ==================================================================== */}
      {/* 1. JUDUL HALAMAN (KEUANGAN & AKSI UTAMA)                             */}
      {/* ==================================================================== */}
      <div className="flex items-center justify-between gap-3 pt-1 pb-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1635] tracking-tight font-['Plus_Jakarta_Sans']">
          Keuangan
        </h1>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsNewExpenseOpen(true)}
            className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-2xl bg-[#6C47FF] hover:bg-[#5835E5] active:scale-98 text-white text-xs sm:text-sm font-semibold shadow-xs transition-all flex items-center gap-1.5 font-['Plus_Jakarta_Sans'] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden xs:inline">Catat Pengeluaran</span>
            <span className="xs:hidden">Pengeluaran</span>
          </button>

          <button
            onClick={() => setIsExportOpen(true)}
            title="Ekspor Rekap Keuangan"
            className="min-h-[40px] min-w-[40px] p-2 rounded-2xl bg-white border border-slate-200/80 text-[#1C1635] hover:bg-[#ECEAF8] shadow-xs transition flex items-center justify-center cursor-pointer"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 2. KONTROL FILTER PERIODE                                            */}
      {/* ==================================================================== */}
      <FinanceControlBar
        showOutletFilter={false}
        periodMode={periodMode}
        onPeriodModeChange={(mode) => {
          setPeriodMode(mode);
          setCurrentPage(1);
        }}
        selectedMonth={selectedMonth}
        onMonthChange={(m) => {
          setSelectedMonth(m);
          setCurrentPage(1);
        }}
        selectedYear={selectedYear}
        onYearChange={(y) => {
          setSelectedYear(y);
          setCurrentPage(1);
        }}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
        onCustomDateChange={(start, end) => {
          setCustomStartDate(start);
          setCustomEndDate(end);
          setCurrentPage(1);
        }}
      />

      {/* ==================================================================== */}
      {/* 3. RINGKASAN KEUANGAN (4 METRIK BERSIH, MINIMALIS, 2x2 PADA MOBILE)   */}
      {/* ==================================================================== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Saldo */}
        <div className="bg-white p-4 sm:p-5 rounded-[24px] border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-600">
              Total Saldo
            </span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#ECEAF8] text-[#6C47FF] flex items-center justify-center shrink-0">
              <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="text-lg sm:text-xl xl:text-2xl font-bold text-[#1C1635] tracking-tight tabular-nums truncate">
            Rp {totalBalance.toLocaleString('id-ID')}
          </div>
        </div>

        {/* Pendapatan */}
        <div className="bg-white p-4 sm:p-5 rounded-[24px] border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-600">
              Pendapatan
            </span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="text-lg sm:text-xl xl:text-2xl font-bold text-[#1C1635] tracking-tight tabular-nums truncate">
            {reportValue('totalIncome', totalRevenue)}
          </div>
          {!liveDay && totalExtraFees > 0 && (
            <p className="text-[10.5px] font-medium text-slate-500 mt-1 truncate">
              Produk Rp {totalProductSales.toLocaleString('id-ID')} · Ongkir Rp {totalExtraFees.toLocaleString('id-ID')}
            </p>
          )}
        </div>

        {/* Pengeluaran */}
        <div className="bg-white p-4 sm:p-5 rounded-[24px] border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-600">
              Pengeluaran
            </span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="text-lg sm:text-xl xl:text-2xl font-bold text-[#1C1635] tracking-tight tabular-nums truncate">
            {reportValue('totalExpense', totalExpense)}
          </div>
        </div>

        {/* Laba Bersih */}
        <div className="bg-white p-4 sm:p-5 rounded-[24px] border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-600">
              Laba Bersih
            </span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#ECEAF8] text-[#6C47FF] flex items-center justify-center shrink-0">
              <PieChart className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div
            className={`text-lg sm:text-xl xl:text-2xl font-bold tracking-tight tabular-nums truncate ${
              netProfit >= 0 ? 'text-[#1C1635]' : 'text-rose-500'
            }`}
          >
            {reportValue('netProfit', netProfit)}
          </div>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 4. GRAFIK ARUS KEUANGAN                                              */}
      {/* ==================================================================== */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        {/* Header Grafik Ringkas */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
          <h2 className="text-sm sm:text-base font-bold text-[#1C1635]">
            Arus Kas
          </h2>
          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#6C47FF]" />
              <span className="text-[11px] font-medium text-slate-600">Pemasukan</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#FB7185]" />
              <span className="text-[11px] font-medium text-slate-600">Pengeluaran</span>
            </div>
          </div>
        </div>

        {/* Canvas Grafik Recharts Kompak */}
        <div className="relative">
          {performanceChartData.every((d) => d.pemasukan === 0 && d.pengeluaran === 0) && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
              <span className="px-3 py-1 rounded-full bg-slate-50/95 text-slate-500 text-xs font-semibold border border-slate-200/80 shadow-xs">
                Belum ada transaksi pada periode ini
              </span>
            </div>
          )}
          <div className="w-full h-52 sm:h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={performanceChartData} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                <defs>
                  <linearGradient id="colorPemasukan" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6C47FF" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#6C47FF" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="colorPengeluaran" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FB7185" stopOpacity={0.16} />
                    <stop offset="95%" stopColor="#FB7185" stopOpacity={0.0} />
                  </linearGradient>
                </defs>

                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />

                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  minTickGap={20}
                  tick={{ fontSize: 10, fill: '#94A3B8', fontFamily: 'Plus Jakarta Sans' }}
                  dy={4}
                />

                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={keuanganYAxisScale.yAxisWidth}
                  domain={[0, keuanganYAxisScale.domainMax]}
                  ticks={keuanganYAxisScale.ticks}
                  tick={{ fontSize: 10, fill: '#94A3B8', fontFamily: 'Plus Jakarta Sans' }}
                  tickFormatter={(val) => formatRupiahFull(Number(val))}
                  dx={-2}
                />

                <Tooltip content={<CustomChartTooltip />} />

                <Area
                  type="monotone"
                  dataKey="pemasukan"
                  name="Pemasukan"
                  stroke="#6C47FF"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorPemasukan)"
                />

                <Area
                  type="monotone"
                  dataKey="pengeluaran"
                  name="Pengeluaran"
                  stroke="#FB7185"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorPengeluaran)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 5. RIWAYAT TRANSAKSI                                                 */}
      {/* ==================================================================== */}
      <div
        ref={ledgerSectionRef}
        id="riwayat-pengeluaran"
        className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden scroll-mt-4"
      >
        {/* Baris Kontrol Riwayat */}
        <div className="p-3.5 sm:p-4 border-b border-slate-100 space-y-2.5">
          <h2 className="text-sm sm:text-base font-bold text-[#1C1635]">
            {typeFilter === 'pengeluaran' ? 'Riwayat Pengeluaran' : 'Riwayat Transaksi'}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Cari transaksi..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-[#6C47FF]"
              />
            </div>

            {/* Filter Jenis */}
            <CustomDropdown
              options={[
                { value: 'semua', label: 'Semua Jenis' },
                { value: 'pemasukan', label: 'Pemasukan' },
                { value: 'pengeluaran', label: 'Pengeluaran' },
              ]}
              value={typeFilter}
              onChange={(val) => {
                setTypeFilter(val as LedgerTypeFilter);
                setCurrentPage(1);
              }}
              compact
              className="w-full"
            />

            {/* Filter Akun */}
            <CustomDropdown
              options={[
                { value: 'semua', label: 'Semua Akun' },
                { value: 'kas_tunai', label: 'Kas Tunai' },
                { value: 'saldo_qris', label: 'Saldo QRIS' },
                { value: 'rekening_bank', label: 'Bank BCA' },
                { value: 'non_kas', label: 'Diskon 100% (Rp 0)' },
              ]}
              value={accountFilter}
              onChange={(val) => {
                setAccountFilter(val);
                setCurrentPage(1);
              }}
              compact
              className="w-full"
            />

            {/* Filter Kategori */}
            <CustomDropdown
              options={[
                { value: 'semua', label: 'Semua Kategori' },
                { value: 'Offline Store', label: 'Penjualan Langsung' },
                { value: 'Online Store', label: 'Pesanan Online' },
                { value: 'Operasional', label: 'Operasional' },
                { value: 'Bahan Baku', label: 'Bahan Baku' },
                { value: 'Kemasan', label: 'Kemasan' },
                { value: 'Transportasi', label: 'Transportasi' },
                { value: 'Gaji', label: 'Gaji' },
                { value: 'Peralatan', label: 'Peralatan' },
                { value: 'Lainnya', label: 'Lainnya' },
              ]}
              value={categoryFilter}
              onChange={(val) => {
                setCategoryFilter(val);
                setCurrentPage(1);
              }}
              compact
              className="w-full"
            />
          </div>
        </div>

        {/* Tabel Desktop & Tablet */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-slate-50/70 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-3.5">Tanggal</th>
                <th className="py-2.5 px-3.5">Keterangan</th>
                <th className="py-2.5 px-3.5">Outlet</th>
                <th className="py-2.5 px-3.5">Akun</th>
                <th className="py-2.5 px-3.5">Jenis</th>
                <th className="py-2.5 px-3.5 text-right">Nominal</th>
                <th className="py-2.5 px-3.5 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedLedger.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    <Receipt className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                    <p className="font-semibold text-slate-600 text-xs">Tidak ada transaksi</p>
                  </td>
                </tr>
              ) : (
                paginatedLedger.map((item) => {
                  const isIncome = item.type === 'pemasukan';
                  const accountLabel =
                    item.account === 'kas_tunai'
                      ? 'Kas Tunai'
                      : item.account === 'saldo_qris'
                        ? 'QRIS'
                        : item.account === 'non_kas'
                          ? 'Diskon 100% (Rp 0)'
                          : 'Bank BCA';

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-purple-50/20 transition-colors cursor-pointer group"
                      onClick={() => handleRowAction(item)}
                    >
                      <td className="py-2.5 px-3.5 text-slate-500 whitespace-nowrap">
                        {formatDateTime(item.date)}
                      </td>
                      <td className="py-2.5 px-3.5 max-w-xs">
                        <div className="font-bold text-slate-800 group-hover:text-[#6C47FF] transition-colors truncate">
                          {item.title}
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                          <Store className="w-3 h-3 text-[#6C47FF]" />
                          <span>{item.outlet}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap text-slate-600">
                        {accountLabel}
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            isIncome
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-600'
                          }`}
                        >
                          {isIncome ? 'Pemasukan' : 'Pengeluaran'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                        <span
                          className={`text-xs font-bold ${
                            isIncome ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isIncome ? '+' : '-'}Rp {item.amount.toLocaleString('id-ID')}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => handleRowAction(item)}
                          className="px-2 py-1 rounded-lg border border-slate-200 hover:border-slate-300 bg-white text-slate-700 font-semibold text-xs hover:bg-slate-50 transition shadow-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3 text-slate-400" />
                          <span>Detail</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Layout Transaksi Mobile Ringkas */}
        <div className="md:hidden divide-y divide-slate-100">
          {paginatedLedger.length === 0 ? (
            <div className="py-8 text-center text-slate-400">
              <Receipt className="w-6 h-6 mx-auto mb-1 text-slate-300" />
              <p className="font-semibold text-slate-600 text-xs">Tidak ada transaksi</p>
            </div>
          ) : (
            paginatedLedger.map((item) => {
              const isIncome = item.type === 'pemasukan';

              return (
                <div
                  key={item.id}
                  onClick={() => handleRowAction(item)}
                  className="p-3 space-y-1.5 active:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-[#1C1635] truncate">{item.title}</span>
                    <span
                      className={`text-xs font-extrabold shrink-0 ${
                        isIncome ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {isIncome ? '+' : '-'}Rp {item.amount.toLocaleString('id-ID')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{formatDateTime(item.date)}</span>
                    <span className="inline-flex items-center gap-1 font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md text-[10px]">
                      <Store className="w-2.5 h-2.5 text-[#6C47FF]" />
                      <span className="truncate max-w-[130px]">{item.outlet}</span>
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="p-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-jakarta">
            <div>
              Hal <b>{currentPage}</b> / <b>{totalPages}</b>
            </div>
            <div className="flex items-center gap-1">
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ==================================================================== */}
      {/* MODALS CONNECTION                                                    */}
      {/* ==================================================================== */}

      <NewExpenseModal
        isOpen={isNewExpenseOpen}
        onClose={() => setIsNewExpenseOpen(false)}
        defaultOutlet={activeOutletId !== 'all' ? activeOutletName : undefined}
        onExpenseAdded={() => {
          showToast('Pengeluaran berhasil dicatat.', 'success');
        }}
      />

      <ExpenseDetailModal
        expense={selectedExpenseForDetail}
        isOpen={!!selectedExpenseForDetail}
        onClose={() => setSelectedExpenseForDetail(null)}
        onCancelled={() => {
          showToast('Pengeluaran berhasil dibatalkan.', 'success');
          setSelectedExpenseForDetail(null);
        }}
      />

      <ReceiptDetailModal
        transaction={selectedTxForReceipt}
        isOpen={!!selectedTxForReceipt}
        onClose={() => setSelectedTxForReceipt(null)}
        onStatusUpdated={(msg, type) => {
          showToast(msg || 'Status transaksi berhasil diperbarui.', type || 'success');
        }}
      />

      <AccountDetailModal
        accountType={selectedAccountForModal}
        isOpen={!!selectedAccountForModal}
        onClose={() => setSelectedAccountForModal(null)}
      />

      <ExportReportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        startDate={dateRange.start}
        endDate={dateRange.end}
        periodLabel={dateRange.label}
      />
    </div>
  );
};
