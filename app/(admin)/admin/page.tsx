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
  Building2,
  ChevronDown,
  CreditCard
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

  // Expanded order list drawer/modal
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
    <div className="w-full min-h-screen pt-24 pb-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
      {/* HEADER & ACTION CONTROLS */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 pb-6 border-b border-navy-deep/10 dark:border-white/10">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            Dashboard{" "}
            <span className="bg-gradient-to-r from-gold-polished via-gold-metallic to-gold-pastel bg-clip-text text-transparent">
              Analytics
            </span>
          </h1>
          <p className="text-sm text-slate-blue dark:text-platinum mt-1">
            Real-time pipeline diagnostics, facility revenue, and operational expenses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => {
              if (availableWorkplaces.length > 0 && !expenseWorkplaceId) {
                setExpenseWorkplaceId(availableWorkplaces[0].id);
              }
              setIsExpenseModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark text-xs font-bold uppercase tracking-wider shadow-lg hover:shadow-gold-metallic/20 transition-all"
          >
            <Plus className="w-4 h-4" />
            Add Expense
          </button>
        </div>
      </div>

      {/* FILTER TOOLBAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 liquid-glass-light dark:liquid-glass-dark p-3.5 rounded-2xl border border-navy-deep/10 dark:border-white/10 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 px-2 text-xs font-bold uppercase tracking-wider text-slate-blue dark:text-platinum">
            <Filter className="w-3.5 h-3.5 text-gold-polished dark:text-gold-metallic" />
            Filter
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-xs font-medium focus:outline-none focus:border-gold-polished"
            />
            <span className="text-xs text-slate-blue dark:text-platinum">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-xs font-medium focus:outline-none focus:border-gold-polished"
            />
          </div>

          {/* Workplace Filter: Only visible if user has multiple workplaces */}
          {availableWorkplaces.length > 1 && (
            <select
              value={selectedWorkplaceId}
              onChange={(e) => setSelectedWorkplaceId(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-xs font-medium focus:outline-none focus:border-gold-polished"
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
              className="px-3 py-1.5 text-xs text-red-500 hover:text-red-600 font-semibold transition-colors"
            >
              Reset
            </button>
          )}
        </div>

        <button
          onClick={fetchDashboardData}
          disabled={loading}
          className="p-2 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark hover:opacity-90 transition-opacity disabled:opacity-50"
          title="Refresh Data"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* ERROR NOTICE */}
      {error && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 flex items-center gap-3 text-sm">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span>{error}</span>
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
          className="space-y-8"
        >
          {/* PRIMARY STATS CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <MetricCard
              title="Total Customers"
              value={data.totalCustomers.toLocaleString()}
              subtitle="Unique ordering accounts"
              icon={<Users className="w-6 h-6 text-gold-polished dark:text-gold-metallic" />}
            />

            <MetricCard
              title="Total Orders"
              value={data.totalOrders.toLocaleString()}
              subtitle="Cumulative order count"
              icon={<ShoppingBag className="w-6 h-6 text-gold-polished dark:text-gold-metallic" />}
            />

            <MetricCard
              title="Delivered Orders"
              value={data.orderPipeline.delivered.count.toLocaleString()}
              subtitle="Successfully fulfilled"
              icon={<PackageCheck className="w-6 h-6 text-emerald-500" />}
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
              icon={<XCircle className="w-6 h-6 text-rose-500" />}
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
          <div className="liquid-glass-light dark:liquid-glass-dark p-6 sm:p-8 rounded-3xl border border-navy-deep/10 dark:border-gold-metallic/15 space-y-6">
            <h2 className="text-xl font-bold tracking-tight">Financial Flow & Net Profitability</h2>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Inflow */}
              <div className="p-5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 space-y-2">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-xs uppercase tracking-wider">
                  <TrendingUp className="w-4 h-4" /> Inflow (Paid & In-Flight Revenue)
                </div>
                {Object.keys(data.financials.revenueByCurrency).length === 0 ? (
                  <p className="text-sm opacity-50 py-2">0.00</p>
                ) : (
                  Object.entries(data.financials.revenueByCurrency).map(([curr, amt]) => (
                    <p key={curr} className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(amt, curr)}
                    </p>
                  ))
                )}
              </div>

              {/* Outflow */}
              <div className="p-5 rounded-2xl bg-rose-500/5 border border-rose-500/20 space-y-2">
                <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-bold text-xs uppercase tracking-wider">
                  <TrendingDown className="w-4 h-4" /> Outflow (Operational Expenses)
                </div>
                {Object.keys(data.financials.expenseByCurrency).length === 0 ? (
                  <p className="text-sm opacity-50 py-2">0.00</p>
                ) : (
                  Object.entries(data.financials.expenseByCurrency).map(([curr, amt]) => (
                    <p key={curr} className="text-2xl font-black text-rose-600 dark:text-rose-400">
                      {formatCurrency(amt, curr)}
                    </p>
                  ))
                )}
              </div>

              {/* Net Balance */}
              <div className="p-5 rounded-2xl bg-gold-polished/5 border border-gold-polished/20 space-y-2">
                <div className="flex items-center gap-2 text-gold-polished dark:text-gold-metallic font-bold text-xs uppercase tracking-wider">
                  <DollarSign className="w-4 h-4" /> Net Operational Balance
                </div>
                {Object.keys(data.financials.netByCurrency).length === 0 ? (
                  <p className="text-sm opacity-50 py-2">0.00</p>
                ) : (
                  Object.entries(data.financials.netByCurrency).map(([curr, net]) => (
                    <p key={curr} className={`text-2xl font-black ${net >= 0 ? "text-emerald-500" : "text-rose-500"}`}>
                      {formatCurrency(net, curr)}
                    </p>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* PIPELINE BOTTLENECKS & STAGES DIAGNOSTICS */}
          <div className="liquid-glass-light dark:liquid-glass-dark p-6 sm:p-8 rounded-3xl border border-navy-deep/10 dark:border-gold-metallic/15 space-y-6">
            <h2 className="text-xl font-bold tracking-tight">Order Lifecycle & Diagnostics</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {/* Stuck at Paid */}
              <div
                onClick={() =>
                  setInspectModal({
                    title: "Orders Stuck at Paid (Unstarted)",
                    orderIds: data.orderPipeline.stuckAtPaid.orderIds,
                  })
                }
                className="p-5 rounded-2xl bg-white/40 dark:bg-navy-deep/40 border border-navy-deep/5 dark:border-white/5 space-y-2 cursor-pointer hover:border-gold-polished transition-all"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-blue dark:text-platinum font-semibold uppercase tracking-wider">
                    Paid (Pending Start)
                  </span>
                  <CreditCard className="w-4 h-4 text-blue-500" />
                </div>
                <p className="text-2xl font-black">{data.orderPipeline.stuckAtPaid.count}</p>
                <p className="text-xs text-slate-blue/80 dark:text-platinum/80">
                  Payment confirmed; laundry not yet processing.
                </p>
              </div>

              {/* Processing */}
              <div
                onClick={() =>
                  setInspectModal({
                    title: "Orders Actively In Processing",
                    orderIds: data.orderPipeline.processing.orderIds,
                  })
                }
                className="p-5 rounded-2xl bg-white/40 dark:bg-navy-deep/40 border border-navy-deep/5 dark:border-white/5 space-y-2 cursor-pointer hover:border-gold-polished transition-all"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-blue dark:text-platinum font-semibold uppercase tracking-wider">
                    In Processing
                  </span>
                  <Clock className="w-4 h-4 text-amber-500" />
                </div>
                <p className="text-2xl font-black text-amber-600 dark:text-amber-400">
                  {data.orderPipeline.processing.count}
                </p>
                <p className="text-xs text-slate-blue/80 dark:text-platinum/80">
                  Washing, drying, or pressing actively underway.
                </p>
              </div>

              {/* Processed */}
              <div
                onClick={() =>
                  setInspectModal({
                    title: "Orders Processed & Awaiting Dispatch",
                    orderIds: data.orderPipeline.processed.orderIds,
                  })
                }
                className="p-5 rounded-2xl bg-white/40 dark:bg-navy-deep/40 border border-navy-deep/5 dark:border-white/5 space-y-2 cursor-pointer hover:border-gold-polished transition-all"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-blue dark:text-platinum font-semibold uppercase tracking-wider">
                    Processed (Awaiting Dispatch)
                  </span>
                  <PackageCheck className="w-4 h-4 text-emerald-500" />
                </div>
                <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                  {data.orderPipeline.processed.count}
                </p>
                <p className="text-xs text-slate-blue/80 dark:text-platinum/80">
                  Ready for customer return or facility pickup.
                </p>
              </div>
            </div>
          </div>
        </motion.div>
      ) : null}

      {/* INSPECT ORDER IDS MODAL */}
      <AnimatePresence>
        {inspectModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md liquid-glass-light dark:liquid-glass-dark rounded-3xl border border-navy-deep/10 dark:border-white/10 p-6 shadow-2xl relative"
            >
              <div className="flex items-center justify-between pb-4 border-b border-navy-deep/5 dark:border-white/5">
                <h3 className="text-sm font-bold uppercase">{inspectModal.title}</h3>
                <button
                  onClick={() => setInspectModal(null)}
                  className="p-1 rounded-full hover:bg-navy-deep/5 dark:hover:bg-white/5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-60 overflow-y-auto space-y-2 py-4">
                {inspectModal.orderIds.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">No order IDs in this category.</p>
                ) : (
                  inspectModal.orderIds.map((id) => (
                    <div
                      key={id}
                      className="p-2.5 rounded-xl bg-white/40 dark:bg-navy-deep/40 text-xs font-mono font-bold flex items-center justify-between"
                    >
                      <span>#{id}</span>
                      <a
                        href={`/admin/orders/${id}`}
                        className="text-[10px] text-gold-polished hover:underline uppercase"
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
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md liquid-glass-light dark:liquid-glass-dark rounded-3xl border border-navy-deep/10 dark:border-white/10 p-6 shadow-2xl relative"
            >
              <div className="flex items-center justify-between pb-4 border-b border-navy-deep/5 dark:border-white/5">
                <h3 className="text-base font-black uppercase flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-gold-polished" /> Log Workplace Expense
                </h3>
                <button
                  onClick={() => setIsExpenseModalOpen(false)}
                  className="p-1.5 rounded-full hover:bg-navy-deep/5 dark:hover:bg-white/5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {expenseError && (
                <div className="mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-semibold">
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
                    className="w-full p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-xs font-semibold focus:outline-none focus:border-gold-polished"
                  >
                    <option value="" disabled>Select Facility Address</option>
                    {availableWorkplaces.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.address}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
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
                      className="w-full p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-xs font-semibold focus:outline-none focus:border-gold-polished"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                      Currency
                    </label>
                    <select
                      value={expenseCurrency}
                      onChange={(e) => setExpenseCurrency(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-xs font-semibold focus:outline-none focus:border-gold-polished"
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
                    className="w-full p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-xs font-semibold focus:outline-none focus:border-gold-polished"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsExpenseModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-navy-deep/10 dark:border-white/10 text-xs font-bold uppercase"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={expenseLoading}
                    className="px-5 py-2 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark text-xs font-bold uppercase disabled:opacity-50 flex items-center gap-2"
                  >
                    {expenseLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : "Save Expense"}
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
  return (
    <div
      onClick={onClick}
      className={`liquid-glass-light dark:liquid-glass-dark p-6 rounded-2xl border border-navy-deep/10 dark:border-gold-metallic/15 hover:border-gold-polished/40 transition-all duration-300 flex flex-col justify-between space-y-4 ${
        onClick ? "cursor-pointer" : ""
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-blue dark:text-platinum">
          {title}
        </span>
        <div className="p-2.5 rounded-xl bg-gold-polished/10 dark:bg-gold-metallic/10">
          {icon}
        </div>
      </div>
      <div>
        <div
          className={`text-3xl font-black ${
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
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-8 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-32 rounded-2xl bg-slate-200 dark:bg-navy-deep/40" />
        ))}
      </div>
      <div className="h-60 rounded-3xl bg-slate-200 dark:bg-navy-deep/40" />
    </div>
  );
}
