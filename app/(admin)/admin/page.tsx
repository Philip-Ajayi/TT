// app/(admin)/admin/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users,
  TrendingUp,
  TrendingDown,
  ShoppingBag,
  Clock,
  RefreshCw,
  AlertCircle,
  PackageCheck,
  Filter,
  DollarSign,
  Plus,
  X,
  XCircle,
  CreditCard,
} from "lucide-react";

interface OverviewData {
  totalCustomers: number;
  totalOrders: number;
  financials: {
    revenueByCurrency: Record<string, number>;
    expenseByCurrency: Record<string, number>;
    netByCurrency: Record<string, number>;
    canceledTotalZero: number;
  };
  orderPipeline: {
    canceled: { count: number; orderIds: string[] };
    stuckAtPaid: { count: number; orderIds: string[] };
    processing: { count: number; orderIds: string[] };
    processed: { count: number; orderIds: string[] };
    delivered: { count: number; orderIds: string[] };
    initiated: { count: number; orderIds: string[] };
    confirmed: { count: number; orderIds: string[] };
  };
}

interface WorkplaceItem {
  id: string;
  address: string;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [selectedWorkplaceId, setSelectedWorkplaceId] = useState<string>("");
  const [availableWorkplaces, setAvailableWorkplaces] = useState<WorkplaceItem[]>([]);

  // Expanded order list modal
  const [inspectModal, setInspectModal] = useState<{ title: string; orderIds: string[] } | null>(null);

  // Quick Add Expense Modal State
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCurrency, setExpenseCurrency] = useState("NGN");
  const [expenseCategory, setExpenseCategory] = useState("");
  const [expenseWorkplaceId, setExpenseWorkplaceId] = useState("");
  const [expenseLoading, setExpenseLoading] = useState(false);
  const [expenseError, setExpenseError] = useState<string | null>(null);

  // Load workplaces
  useEffect(() => {
    fetch("/api/workplaces")
      .then((res) => res.json())
      .then((resData) => {
        const wps = resData.workplaces || [];
        setAvailableWorkplaces(wps);
        if (wps.length === 1) {
          setExpenseWorkplaceId(wps[0].id);
        }
      })
      .catch(console.error);
  }, []);

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (startDate) params.append("startDate", startDate);
      if (endDate) params.append("endDate", endDate);
      if (selectedWorkplaceId) params.append("workplaceId", selectedWorkplaceId);

      const res = await fetch(`/api/dashboard/overview?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`Failed to fetch dashboard data (${res.status})`);
      }

      const result: OverviewData = await res.json();
      setData(result);
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, selectedWorkplaceId]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleResetFilters = () => {
    setStartDate("");
    setEndDate("");
    setSelectedWorkplaceId("");
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseWorkplaceId || !expenseAmount || !expenseCategory) {
      setExpenseError("Please fill out all fields.");
      return;
    }

    try {
      setExpenseLoading(true);
      setExpenseError(null);

      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyAddressId: expenseWorkplaceId,
          amount: parseFloat(expenseAmount),
          currencyCode: expenseCurrency,
          category: expenseCategory,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Could not log expense");
      }

      setExpenseAmount("");
      setExpenseCategory("");
      setIsExpenseModalOpen(false);
      fetchDashboardData();
    } catch (err: any) {
      setExpenseError(err.message);
    } finally {
      setExpenseLoading(false);
    }
  };

  const formatCurrency = (val: number, currencyCode: string) => {
    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: currencyCode,
        maximumFractionDigits: 2,
      }).format(val || 0);
    } catch {
      return `${currencyCode} ${(val || 0).toLocaleString()}`;
    }
  };

  return (
    <div className="w-full min-h-screen pt-20 sm:pt-24 pb-12 sm:pb-16 px-3 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-6 sm:space-y-8">
      {/* HEADER & ACTION CONTROLS */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 sm:gap-6 pb-5 sm:pb-6 border-b border-navy-deep/10 dark:border-white/10">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight">
            Dashboard{" "}
            <span className="bg-gradient-to-r from-gold-polished via-gold-metallic to-gold-pastel bg-clip-text text-transparent">
              Analytics
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-blue dark:text-platinum mt-1">
            Real-time pipeline diagnostics, facility revenue, and operational expenses.
          </p>
        </div>

        <button
          onClick={() => {
            if (availableWorkplaces.length > 0 && !expenseWorkplaceId) {
              setExpenseWorkplaceId(availableWorkplaces[0].id);
            }
            setIsExpenseModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark text-xs font-bold uppercase tracking-wider shadow-lg hover:shadow-gold-metallic/20 transition-all shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Expense
        </button>
      </div>

      {/* FILTER TOOLBAR */}
      <div className="liquid-glass-light dark:liquid-glass-dark p-3.5 sm:p-4 rounded-2xl border border-navy-deep/10 dark:border-white/10 shadow-sm space-y-3 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center gap-2.5 sm:gap-3 w-full">
          {/* Top row on mobile: Label + Refresh */}
          <div className="flex items-center justify-between sm:col-span-2 lg:col-span-1 lg:w-auto">
            <div className="flex items-center gap-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-blue dark:text-platinum">
              <Filter className="w-3.5 h-3.5 text-gold-polished dark:text-gold-metallic" />
              Filter
            </div>

            <button
              onClick={fetchDashboardData}
              disabled={loading}
              aria-label="Refresh Data"
              title="Refresh Data"
              className="lg:hidden p-2 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>

          {/* Date Range: Stacked on narrow phones, inline on sm+ */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:col-span-2 lg:w-auto">
            <input
              type="date"
              aria-label="Start date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 sm:py-1.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-sm sm:text-xs font-medium focus:outline-none focus:border-gold-polished transition-all"
            />
            <span className="hidden sm:inline text-xs text-slate-blue dark:text-platinum text-center">
              to
            </span>
            <input
              type="date"
              aria-label="End date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 sm:py-1.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-sm sm:text-xs font-medium focus:outline-none focus:border-gold-polished transition-all"
            />
          </div>

          {/* Workplace Filter: Only visible if user has multiple workplaces */}
          {availableWorkplaces.length > 1 && (
            <select
              aria-label="Filter by workplace"
              value={selectedWorkplaceId}
              onChange={(e) => setSelectedWorkplaceId(e.target.value)}
              className="w-full sm:col-span-2 lg:col-span-1 lg:w-auto lg:max-w-[240px] truncate px-3 py-2 sm:py-1.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-sm sm:text-xs font-medium focus:outline-none focus:border-gold-polished transition-all"
            >
              <option value="">All Permitted Workplaces</option>
              {availableWorkplaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.address}
                </option>
              ))}
            </select>
          )}

          {(startDate || endDate || selectedWorkplaceId) && (
            <button
              onClick={handleResetFilters}
              className="sm:col-span-2 lg:col-span-1 justify-self-start px-3 py-1.5 text-xs text-red-500 hover:text-red-600 font-semibold transition-colors"
            >
              Reset Filters
            </button>
          )}
        </div>

        {/* Desktop Refresh */}
        <button
          onClick={fetchDashboardData}
          disabled={loading}
          aria-label="Refresh Data"
          title="Refresh Data"
          className="hidden lg:inline-flex p-2 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark hover:opacity-90 transition-opacity disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* ERROR NOTICE */}
      {error && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 flex items-center gap-3 text-xs sm:text-sm">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {/* DASHBOARD CONTENT */}
      {loading ? (
        <DashboardSkeleton />
      ) : data ? (
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="space-y-6 sm:space-y-8"
        >
          {/* PRIMARY STATS CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            <MetricCard
              title="Total Customers"
              value={data.totalCustomers.toLocaleString()}
              subtitle="Unique ordering accounts"
              icon={<Users className="w-5 h-5 sm:w-6 sm:h-6 text-gold-polished dark:text-gold-metallic" />}
            />

            <MetricCard
              title="Total Orders"
              value={data.totalOrders.toLocaleString()}
              subtitle="Cumulative order count"
              icon={<ShoppingBag className="w-5 h-5 sm:w-6 sm:h-6 text-gold-polished dark:text-gold-metallic" />}
            />

            <MetricCard
              title="Delivered Orders"
              value={data.orderPipeline.delivered.count.toLocaleString()}
              subtitle="Successfully fulfilled"
              icon={<PackageCheck className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-500" />}
              highlight="emerald"
              onClick={() =>
                setInspectModal({
                  title: "Delivered Orders",
                  orderIds: data.orderPipeline.delivered.orderIds,
                })
              }
            />

            <MetricCard
              title="Canceled Orders"
              value={data.financials.canceledTotalZero.toLocaleString()}
              subtitle="Tracked as 0 income"
              icon={<XCircle className="w-5 h-5 sm:w-6 sm:h-6 text-rose-500" />}
              highlight="rose"
              onClick={() =>
                setInspectModal({
                  title: "Canceled Orders",
                  orderIds: data.orderPipeline.canceled.orderIds,
                })
              }
            />
          </div>

          {/* FINANCIAL FLOW OVERVIEW */}
          <div className="liquid-glass-light dark:liquid-glass-dark p-4 sm:p-6 lg:p-8 rounded-2xl sm:rounded-3xl border border-navy-deep/10 dark:border-gold-metallic/15 space-y-4 sm:space-y-6">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight">
              Financial Flow &amp; Net Profitability
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {/* Inflow */}
              <div className="p-4 sm:p-5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 space-y-2 min-w-0">
                <div className="flex items-start sm:items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-xs uppercase tracking-wider">
                  <TrendingUp className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
                  <span>Inflow (Paid &amp; In-Flight Revenue)</span>
                </div>
                {Object.keys(data.financials.revenueByCurrency).length === 0 ? (
                  <p className="text-sm opacity-50 py-1.5">0.00</p>
                ) : (
                  <div className="space-y-1">
                    {Object.entries(data.financials.revenueByCurrency).map(([curr, amt]) => (
                      <p
                        key={curr}
                        className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 break-words"
                      >
                        {formatCurrency(amt, curr)}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Outflow */}
              <div className="p-4 sm:p-5 rounded-2xl bg-rose-500/5 border border-rose-500/20 space-y-2 min-w-0">
                <div className="flex items-start sm:items-center gap-2 text-rose-600 dark:text-rose-400 font-bold text-xs uppercase tracking-wider">
                  <TrendingDown className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
                  <span>Outflow (Operational Expenses)</span>
                </div>
                {Object.keys(data.financials.expenseByCurrency).length === 0 ? (
                  <p className="text-sm opacity-50 py-1.5">0.00</p>
                ) : (
                  <div className="space-y-1">
                    {Object.entries(data.financials.expenseByCurrency).map(([curr, amt]) => (
                      <p
                        key={curr}
                        className="text-xl sm:text-2xl font-black text-rose-600 dark:text-rose-400 break-words"
                      >
                        {formatCurrency(amt, curr)}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Net Balance */}
              <div className="md:col-span-2 lg:col-span-1 p-4 sm:p-5 rounded-2xl bg-gold-polished/5 border border-gold-polished/20 space-y-2 min-w-0">
                <div className="flex items-start sm:items-center gap-2 text-gold-polished dark:text-gold-metallic font-bold text-xs uppercase tracking-wider">
                  <DollarSign className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
                  <span>Net Operational Balance</span>
                </div>
                {Object.keys(data.financials.netByCurrency).length === 0 ? (
                  <p className="text-sm opacity-50 py-1.5">0.00</p>
                ) : (
                  <div className="space-y-1">
                    {Object.entries(data.financials.netByCurrency).map(([curr, net]) => (
                      <p
                        key={curr}
                        className={`text-xl sm:text-2xl font-black break-words ${
                          net >= 0 ? "text-emerald-500" : "text-rose-500"
                        }`}
                      >
                        {formatCurrency(net, curr)}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* PIPELINE BOTTLENECKS & STAGES DIAGNOSTICS */}
          <div className="liquid-glass-light dark:liquid-glass-dark p-4 sm:p-6 lg:p-8 rounded-2xl sm:rounded-3xl border border-navy-deep/10 dark:border-gold-metallic/15 space-y-4 sm:space-y-6">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight">
              Order Lifecycle &amp; Diagnostics
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {/* Stuck at Paid */}
              <button
                type="button"
                onClick={() =>
                  setInspectModal({
                    title: "Orders Stuck at Paid (Unstarted)",
                    orderIds: data.orderPipeline.stuckAtPaid.orderIds,
                  })
                }
                className="text-left p-4 sm:p-5 rounded-2xl bg-white/40 dark:bg-navy-deep/40 border border-navy-deep/5 dark:border-white/5 space-y-2 cursor-pointer hover:border-gold-polished transition-all min-w-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-blue dark:text-platinum font-semibold uppercase tracking-wider">
                    Paid (Pending Start)
                  </span>
                  <CreditCard className="w-4 h-4 text-blue-500 shrink-0" />
                </div>
                <p className="text-2xl font-black">{data.orderPipeline.stuckAtPaid.count}</p>
                <p className="text-xs text-slate-blue/80 dark:text-platinum/80">
                  Payment confirmed; laundry not yet processing.
                </p>
              </button>

              {/* Processing */}
              <button
                type="button"
                onClick={() =>
                  setInspectModal({
                    title: "Orders Actively In Processing",
                    orderIds: data.orderPipeline.processing.orderIds,
                  })
                }
                className="text-left p-4 sm:p-5 rounded-2xl bg-white/40 dark:bg-navy-deep/40 border border-navy-deep/5 dark:border-white/5 space-y-2 cursor-pointer hover:border-gold-polished transition-all min-w-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-blue dark:text-platinum font-semibold uppercase tracking-wider">
                    In Processing
                  </span>
                  <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                </div>
                <p className="text-2xl font-black text-amber-600 dark:text-amber-400">
                  {data.orderPipeline.processing.count}
                </p>
                <p className="text-xs text-slate-blue/80 dark:text-platinum/80">
                  Washing, drying, or pressing actively underway.
                </p>
              </button>

              {/* Processed */}
              <button
                type="button"
                onClick={() =>
                  setInspectModal({
                    title: "Orders Processed & Awaiting Dispatch",
                    orderIds: data.orderPipeline.processed.orderIds,
                  })
                }
                className="sm:col-span-2 lg:col-span-1 text-left p-4 sm:p-5 rounded-2xl bg-white/40 dark:bg-navy-deep/40 border border-navy-deep/5 dark:border-white/5 space-y-2 cursor-pointer hover:border-gold-polished transition-all min-w-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-blue dark:text-platinum font-semibold uppercase tracking-wider">
                    Processed (Awaiting Dispatch)
                  </span>
                  <PackageCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                </div>
                <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                  {data.orderPipeline.processed.count}
                </p>
                <p className="text-xs text-slate-blue/80 dark:text-platinum/80">
                  Ready for customer return or facility pickup.
                </p>
              </button>
            </div>
          </div>
        </motion.div>
      ) : null}

      {/* INSPECT ORDER IDS MODAL */}
      <AnimatePresence>
        {inspectModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden liquid-glass-light dark:liquid-glass-dark rounded-2xl sm:rounded-3xl border border-navy-deep/10 dark:border-white/10 p-4 sm:p-6 shadow-2xl relative"
            >
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-navy-deep/5 dark:border-white/5 shrink-0">
                <h3 className="text-xs sm:text-sm font-bold uppercase break-words min-w-0">
                  {inspectModal.title}
                </h3>
                <button
                  onClick={() => setInspectModal(null)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-full hover:bg-navy-deep/5 dark:hover:bg-white/5 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="overflow-y-auto space-y-2 py-4 flex-1 min-h-0">
                {inspectModal.orderIds.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    No order IDs in this category.
                  </p>
                ) : (
                  inspectModal.orderIds.map((id) => (
                    <div
                      key={id}
                      className="p-2.5 sm:p-3 rounded-xl bg-white/40 dark:bg-navy-deep/40 text-xs font-mono font-bold flex items-center justify-between gap-3"
                    >
                      <span className="break-all min-w-0">#{id}</span>
                      <a
                        href={`/admin/orders/${id}`}
                        className="text-[10px] font-sans text-gold-polished hover:underline uppercase shrink-0"
                      >
                        Inspect
                      </a>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* QUICK LOG EXPENSE MODAL */}
      <AnimatePresence>
        {isExpenseModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md max-h-[90vh] overflow-y-auto liquid-glass-light dark:liquid-glass-dark rounded-2xl sm:rounded-3xl border border-navy-deep/10 dark:border-white/10 p-5 sm:p-6 shadow-2xl relative"
            >
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-navy-deep/5 dark:border-white/5">
                <h3 className="text-sm sm:text-base font-black uppercase flex items-center gap-2 min-w-0">
                  <DollarSign className="w-5 h-5 text-gold-polished shrink-0" />
                  <span className="truncate">Log Workplace Expense</span>
                </h3>
                <button
                  onClick={() => setIsExpenseModalOpen(false)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-full hover:bg-navy-deep/5 dark:hover:bg-white/5 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {expenseError && (
                <div className="mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-semibold break-words">
                  {expenseError}
                </div>
              )}

              <form onSubmit={handleCreateExpense} className="space-y-4 mt-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                    Workplace Facility
                  </label>
                  <select
                    value={expenseWorkplaceId}
                    onChange={(e) => setExpenseWorkplaceId(e.target.value)}
                    required
                    className="w-full p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-sm sm:text-xs font-semibold focus:outline-none focus:border-gold-polished"
                  >
                    <option value="" disabled>
                      Select Facility Address
                    </option>
                    {availableWorkplaces.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.address}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                      Amount
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder="0.00"
                      value={expenseAmount}
                      onChange={(e) => setExpenseAmount(e.target.value)}
                      required
                      className="w-full p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-sm sm:text-xs font-semibold focus:outline-none focus:border-gold-polished"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                      Currency
                    </label>
                    <select
                      value={expenseCurrency}
                      onChange={(e) => setExpenseCurrency(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-sm sm:text-xs font-semibold focus:outline-none focus:border-gold-polished"
                    >
                      <option value="NGN">NGN</option>
                      <option value="USD">USD</option>
                      <option value="GBP">GBP</option>
                      <option value="EUR">EUR</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                    Reason / Category
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Detergent restock, Generator diesel"
                    value={expenseCategory}
                    onChange={(e) => setExpenseCategory(e.target.value)}
                    required
                    className="w-full p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-sm sm:text-xs font-semibold focus:outline-none focus:border-gold-polished"
                  />
                </div>

                <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => setIsExpenseModalOpen(false)}
                    className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl border border-navy-deep/10 dark:border-white/10 text-xs font-bold uppercase"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={expenseLoading}
                    className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark text-xs font-bold uppercase disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {expenseLoading ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      "Save Expense"
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MetricCard({
  title,
  value,
  subtitle,
  icon,
  highlight,
  onClick,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
  highlight?: "emerald" | "amber" | "rose";
  onClick?: () => void;
}) {
  const baseClass =
    "liquid-glass-light dark:liquid-glass-dark p-4 sm:p-6 rounded-2xl border border-navy-deep/10 dark:border-gold-metallic/15 hover:border-gold-polished/40 transition-all duration-300 flex flex-col justify-between space-y-3 sm:space-y-4 min-w-0 w-full text-left";

  const content = (
    <>
      <div className="flex items-center justify-between gap-2 w-full">
        <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-blue dark:text-platinum">
          {title}
        </span>
        <div className="p-2 sm:p-2.5 rounded-xl bg-gold-polished/10 dark:bg-gold-metallic/10 shrink-0">
          {icon}
        </div>
      </div>
      <div className="min-w-0">
        <div
          className={`text-2xl sm:text-3xl font-black break-words ${
            highlight === "emerald"
              ? "text-emerald-600 dark:text-emerald-400"
              : highlight === "amber"
              ? "text-amber-600 dark:text-amber-400"
              : highlight === "rose"
              ? "text-rose-600 dark:text-rose-400"
              : ""
          }`}
        >
          {value}
        </div>
        <p className="text-xs text-slate-blue/80 dark:text-platinum/80 mt-1">{subtitle}</p>
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${baseClass} cursor-pointer`}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 sm:space-y-8 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-28 sm:h-32 rounded-2xl bg-slate-200 dark:bg-navy-deep/40" />
        ))}
      </div>
      <div className="h-56 sm:h-60 rounded-2xl sm:rounded-3xl bg-slate-200 dark:bg-navy-deep/40" />
      <div className="h-44 sm:h-48 rounded-2xl sm:rounded-3xl bg-slate-200 dark:bg-navy-deep/40" />
    </div>
  );
}