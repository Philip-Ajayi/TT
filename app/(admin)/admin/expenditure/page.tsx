// app/(admin)/admin/expenditure/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  TrendingUp,
  TrendingDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  RefreshCw,
  AlertCircle,
  User,
  Tag,
  Calendar,
  Plus,
  X,
  Building2,
  DollarSign
} from "lucide-react";

interface Transaction {
  type: "inflow" | "outflow" | "payment" | "expense";
  id: string;
  userId?: string;
  userName?: string;
  adminId?: string;
  category?: string;
  amount: number;
  currencyCode: string;
  date: string;
  status?: string;
}

interface WorkplaceItem {
  id: string;
  address: string;
}

interface PaginationMeta {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
}

export default function ExpenditureSpreadPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    totalCount: 0,
    totalPages: 1,
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [selectedWorkplaceId, setSelectedWorkplaceId] = useState<string>("");
  const [availableWorkplaces, setAvailableWorkplaces] = useState<WorkplaceItem[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(20);

  // Add Expense Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalAmount, setModalAmount] = useState("");
  const [modalCurrency, setModalCurrency] = useState("NGN");
  const [modalCategory, setModalCategory] = useState("");
  const [modalWorkplaceId, setModalWorkplaceId] = useState("");
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // 1. Fetch available workplaces
  useEffect(() => {
    fetch("/api/workplaces")
      .then((res) => res.json())
      .then((data) => {
        const wps = data.workplaces || [];
        setAvailableWorkplaces(wps);
        if (wps.length === 1) {
          setModalWorkplaceId(wps[0].id);
        }
      })
      .catch(console.error);
  }, []);

  // 2. Fetch Spread Transactions
  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (startDate) params.append("startDate", startDate);
      if (endDate) params.append("endDate", endDate);
      if (selectedWorkplaceId) params.append("workplaceId", selectedWorkplaceId);
      params.append("page", currentPage.toString());
      params.append("limit", limit.toString());

      const res = await fetch(`/api/dashboard/spread?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`Failed to fetch transactions (${res.status})`);
      }

      const data = await res.json();
      setTransactions(data.transactions || []);
      setPagination(
        data.pagination || {
          page: 1,
          limit: 20,
          totalCount: 0,
          totalPages: 1,
        }
      );
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, selectedWorkplaceId, currentPage, limit]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const handleResetFilters = () => {
    setStartDate("");
    setEndDate("");
    setSelectedWorkplaceId("");
    setCurrentPage(1);
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalWorkplaceId || !modalAmount || !modalCategory) {
      setModalError("Please fill out all required fields.");
      return;
    }

    try {
      setModalLoading(true);
      setModalError(null);

      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyAddressId: modalWorkplaceId,
          amount: parseFloat(modalAmount),
          currencyCode: modalCurrency,
          category: modalCategory,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to log expense");
      }

      // Reset and close
      setModalAmount("");
      setModalCategory("");
      setIsModalOpen(false);
      fetchTransactions();
    } catch (err: any) {
      setModalError(err.message);
    } finally {
      setModalLoading(false);
    }
  };

  const formatCurrency = (val: number, currencyCode: string) => {
    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: currencyCode,
        maximumFractionDigits: 2,
      }).format(val);
    } catch {
      return `${currencyCode} ${val.toLocaleString()}`;
    }
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="w-full min-h-screen pt-24 pb-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
      {/* HEADER & FILTER TOOLBAR */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 pb-6 border-b border-navy-deep/10 dark:border-white/10">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            Financial{" "}
            <span className="bg-gradient-to-r from-gold-polished via-gold-metallic to-gold-pastel bg-clip-text text-transparent">
              Spread & Ledger
            </span>
          </h1>
          <p className="text-sm text-slate-blue dark:text-platinum mt-1">
            Audit customer payment inflows and facility operational expenses in a unified timeline.
          </p>
        </div>

        {/* Action Button: Log Expense */}
        <button
          onClick={() => {
            if (availableWorkplaces.length > 0 && !modalWorkplaceId) {
              setModalWorkplaceId(availableWorkplaces[0].id);
            }
            setIsModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark text-xs font-bold uppercase tracking-wider shadow-lg hover:shadow-gold-metallic/20 transition-all self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          Log New Expense
        </button>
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
              onChange={(e) => {
                setStartDate(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-xs font-medium focus:outline-none focus:border-gold-polished transition-all"
            />
            <span className="text-xs text-slate-blue dark:text-platinum">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-xs font-medium focus:outline-none focus:border-gold-polished transition-all"
            />
          </div>

          {/* Workplace Filter: Only visible if multiple facilities exist */}
          {availableWorkplaces.length > 1 && (
            <select
              value={selectedWorkplaceId}
              onChange={(e) => {
                setSelectedWorkplaceId(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-xs font-medium focus:outline-none focus:border-gold-polished transition-all"
            >
              <option value="">All Permitted Facilities</option>
              {availableWorkplaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.address}
                </option>
              ))}
            </select>
          )}

          <select
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="px-3 py-1.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-xs font-medium focus:outline-none focus:border-gold-polished transition-all"
          >
            <option value={10}>10 per page</option>
            <option value={20}>20 per page</option>
            <option value={50}>50 per page</option>
          </select>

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
          onClick={fetchTransactions}
          disabled={loading}
          className="p-2 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark hover:opacity-90 transition-opacity disabled:opacity-50"
          title="Refresh Ledger"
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

      {/* TRANSACTIONS TABLE */}
      <div className="liquid-glass-light dark:liquid-glass-dark rounded-3xl border border-navy-deep/10 dark:border-gold-metallic/15 overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-navy-deep/10 dark:border-white/10 bg-white/30 dark:bg-navy-deep/30 text-xs font-bold uppercase tracking-wider text-slate-blue dark:text-platinum">
                <th className="py-4 px-6">Flow Type</th>
                <th className="py-4 px-6">Entity / Description</th>
                <th className="py-4 px-6">Transaction Ref</th>
                <th className="py-4 px-6">Date</th>
                <th className="py-4 px-6 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-deep/5 dark:divide-white/5 text-sm">
              {loading ? (
                <TableSkeleton rows={limit > 10 ? 10 : limit} />
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-blue dark:text-platinum opacity-70">
                    No financial transactions found for the selected timeframe.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => {
                  const isInflow = tx.type === "inflow" || tx.type === "payment";
                  return (
                    <tr
                      key={`${tx.type}-${tx.id}`}
                      className="hover:bg-white/40 dark:hover:bg-navy-deep/40 transition-colors"
                    >
                      <td className="py-4 px-6">
                        {isInflow ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            <TrendingUp className="w-3.5 h-3.5" />
                            Revenue Inflow
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                            <TrendingDown className="w-3.5 h-3.5" />
                            Expense Outflow
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-6 font-medium">
                        {isInflow ? (
                          <div className="flex items-center gap-2">
                            <User className="w-4 h-4 text-slate-blue dark:text-platinum opacity-60" />
                            <span>{tx.userName || "Customer Order"}</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <Tag className="w-4 h-4 text-gold-polished dark:text-gold-metallic" />
                            <span className="capitalize">{tx.userName || tx.category || "Expense"}</span>
                            {tx.userId && (
                              <span className="text-xs text-slate-blue/60 dark:text-platinum/60">
                                (By: {tx.userId})
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-4 px-6 font-mono text-xs text-slate-blue dark:text-platinum opacity-80">
                        {tx.id}
                      </td>

                      <td className="py-4 px-6 text-xs text-slate-blue dark:text-platinum">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 opacity-60" />
                          {formatDate(tx.date)}
                        </div>
                      </td>

                      <td className="py-4 px-6 text-right font-black text-base">
                        <span
                          className={
                            isInflow
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }
                        >
                          {isInflow ? "+" : "-"}
                          {formatCurrency(Number(tx.amount), tx.currencyCode)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        {!loading && pagination.totalPages > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 border-t border-navy-deep/10 dark:border-white/10 bg-white/20 dark:bg-navy-deep/20 text-xs text-slate-blue dark:text-platinum">
            <div>
              Showing <span className="font-bold">{transactions.length}</span> of{" "}
              <span className="font-bold">{pagination.totalCount}</span> records
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={currentPage === 1 || loading}
                className="p-2 rounded-xl border border-navy-deep/10 dark:border-white/10 hover:border-gold-polished disabled:opacity-40 transition-all"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 py-1 font-bold">
                {pagination.page} / {pagination.totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((prev) => Math.min(prev + 1, pagination.totalPages))}
                disabled={currentPage >= pagination.totalPages || loading}
                className="p-2 rounded-xl border border-navy-deep/10 dark:border-white/10 hover:border-gold-polished disabled:opacity-40 transition-all"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL: ADD EXPENSE */}
      <AnimatePresence>
        {isModalOpen && (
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
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 rounded-full hover:bg-navy-deep/5 dark:hover:bg-white/5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {modalError && (
                <div className="mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-semibold">
                  {modalError}
                </div>
              )}

              <form onSubmit={handleAddExpense} className="space-y-4 mt-4">
                {/* Select Workplace Facility */}
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                    Facility Workplace
                  </label>
                  <select
                    value={modalWorkplaceId}
                    onChange={(e) => setModalWorkplaceId(e.target.value)}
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

                {/* Amount & Currency */}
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
                      value={modalAmount}
                      onChange={(e) => setModalAmount(e.target.value)}
                      required
                      className="w-full p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-xs font-semibold focus:outline-none focus:border-gold-polished"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                      Currency
                    </label>
                    <select
                      value={modalCurrency}
                      onChange={(e) => setModalCurrency(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-xs font-semibold focus:outline-none focus:border-gold-polished"
                    >
                      <option value="NGN">NGN</option>
                      <option value="USD">USD</option>
                      <option value="GBP">GBP</option>
                      <option value="EUR">EUR</option>
                    </select>
                  </div>
                </div>

                {/* Category */}
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                    Expense Category / Reason
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Detergent restock, Generator fuel, Iron repair"
                    value={modalCategory}
                    onChange={(e) => setModalCategory(e.target.value)}
                    required
                    className="w-full p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 text-xs font-semibold focus:outline-none focus:border-gold-polished"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-navy-deep/10 dark:border-white/10 text-xs font-bold uppercase"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={modalLoading}
                    className="px-5 py-2 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark text-xs font-bold uppercase disabled:opacity-50 flex items-center gap-2"
                  >
                    {modalLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : "Save Expense"}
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

function TableSkeleton({ rows }: { rows: number }) {
  return (
    <>
      {[...Array(rows)].map((_, i) => (
        <tr key={i} className="animate-pulse">
          <td className="py-4 px-6"><div className="h-6 w-28 bg-slate-200 dark:bg-navy-deep/50 rounded-full" /></td>
          <td className="py-4 px-6"><div className="h-4 w-36 bg-slate-200 dark:bg-navy-deep/50 rounded-md" /></td>
          <td className="py-4 px-6"><div className="h-4 w-24 bg-slate-200 dark:bg-navy-deep/50 rounded-md" /></td>
          <td className="py-4 px-6"><div className="h-4 w-28 bg-slate-200 dark:bg-navy-deep/50 rounded-md" /></td>
          <td className="py-4 px-6 text-right"><div className="h-5 w-20 bg-slate-200 dark:bg-navy-deep/50 rounded-md ml-auto" /></td>
        </tr>
      ))}
    </>
  );
}