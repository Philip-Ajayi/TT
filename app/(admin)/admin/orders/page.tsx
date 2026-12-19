// app/(admin)/orders/page.tsx
'use client';

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Calendar,
  Search,
  RefreshCw,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  FileText,
  User,
  ShieldCheck,
  History,
  X,
  CreditCard,
  Building2,
  Check,
} from "lucide-react";

interface Order {
  id: string;
  createdAt: string;
  status: string;
  currency: string;
  netAmount: number | null;
  paymentDate?: string | null;
  companyAddressId?: string | null;
  customerName?: string;
  customerEmail?: string;
}

interface WorkplaceItem {
  id: string;
  address: string;
}

interface PaginationMeta {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

interface AdminLog {
  adminName: string;
  workplace: string[];
  action: string;
  details: string;
}

const STATUS_TABS = [
  'All',
  'Initiated',
  'Confirmed',
  'Paid',
  'Processing',
  'Processed',
  'Delivered',
  'Canceled',
] as const;

export default function AdminOrdersPage() {
  const router = useRouter();

  const [selectedStatusTab, setSelectedStatusTab] = useState<string>("All");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedWorkplaceId, setSelectedWorkplaceId] = useState<string>("");
  const [availableWorkplaces, setAvailableWorkplaces] = useState<WorkplaceItem[]>([]);

  const [orders, setOrders] = useState<Order[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    pageSize: 20,
    totalCount: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Admin Logs Modal State
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [logsLoading, setLogsLoading] = useState<boolean>(false);

  const fetchOrders = useCallback(
    async (page: number) => {
      try {
        setLoading(true);
        setError(null);

        const params = new URLSearchParams({
          page: page.toString(),
        });

        if (selectedStatusTab !== "All") params.append("status", selectedStatusTab);
        if (startDate) params.append("startDate", startDate);
        if (endDate) params.append("endDate", endDate);
        if (searchQuery.trim()) params.append("search", searchQuery.trim());
        if (selectedWorkplaceId) params.append("workplaceId", selectedWorkplaceId);

        const res = await fetch(`/api/orders?${params.toString()}`);
        if (!res.ok) {
          throw new Error(`Could not load orders (status: ${res.status})`);
        }

        const data = await res.json();
        setOrders(data.orders || []);
        setAvailableWorkplaces(data.availableWorkplaces || []);
        setMeta({
          page: data.page,
          pageSize: data.pageSize,
          totalCount: data.totalCount,
          totalPages: data.totalPages,
        });
      } catch (err: any) {
        setError(err.message || "Something went wrong while fetching orders.");
      } finally {
        setLoading(false);
      }
    },
    [selectedStatusTab, startDate, endDate, searchQuery, selectedWorkplaceId]
  );

  useEffect(() => {
    fetchOrders(currentPage);
  }, [fetchOrders, currentPage]);

  const handleFetchLogs = async (orderId: string) => {
    setSelectedOrderId(orderId);
    setLogs([]);
    setLogsLoading(true);
    try {
      const res = await fetch(`/api/orders/${orderId}/admin-logs`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLogsLoading(false);
    }
  };

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentPage !== 1) {
      setCurrentPage(1);
    } else {
      fetchOrders(1);
    }
  };

  const handleResetFilters = () => {
    setStartDate("");
    setEndDate("");
    setSearchQuery("");
    setSelectedWorkplaceId("");
    setSelectedStatusTab("All");
    setCurrentPage(1);
  };

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });

  const getStatusBadge = (status: string) => {
    const s = status.toLowerCase();
    if (s === "completed" || s === "delivered") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-bold uppercase bg-green-500/10 text-green-500 border border-green-500/20 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 shrink-0" /> {status}
        </span>
      );
    }
    if (s === "confirmed") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-bold uppercase bg-blue-500/10 text-blue-500 border border-blue-500/20 whitespace-nowrap">
          <Check className="w-3 h-3 shrink-0" /> Confirmed
        </span>
      );
    }
    if (s === "processing" || s === "processed") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-bold uppercase bg-amber-500/10 text-amber-500 border border-amber-500/20 whitespace-nowrap">
          <Clock className="w-3 h-3 shrink-0" /> {status}
        </span>
      );
    }
    if (s === "canceled") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-bold uppercase bg-red-500/10 text-red-500 border border-red-500/20 whitespace-nowrap">
          <X className="w-3 h-3 shrink-0" /> {status}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-bold uppercase bg-navy-deep/10 dark:bg-white/10 text-slate-blue dark:text-platinum whitespace-nowrap">
        {status}
      </span>
    );
  };

  return (
    <div className="w-full pt-24 sm:pt-32 pb-16 sm:pb-24 px-3 sm:px-6 lg:px-8 max-w-7xl mx-auto flex-1 flex flex-col">
      {/* Page Title */}
      <div className="text-left mb-5 sm:mb-6">
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black uppercase tracking-tight mb-1.5 sm:mb-2">
          Order{" "}
          <span className="bg-gradient-to-r from-gold-polished via-gold-metallic to-gold-pastel bg-clip-text text-transparent">
            Management
          </span>
        </h1>
        <p className="text-slate-blue dark:text-platinum text-xs sm:text-sm max-w-xl">
          Search orders by ID or customer, filter by facility workplace, status, and date range.
        </p>
      </div>

      {/* ONE-CLICK STATUS TABS */}
      <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-3 mb-5 sm:mb-6 -mx-1 px-1 scrollbar-none">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => {
              setSelectedStatusTab(tab);
              setCurrentPage(1);
            }}
            className={`px-3.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold uppercase tracking-wider shrink-0 transition-all ${
              selectedStatusTab === tab
                ? "bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark shadow-md"
                : "border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 text-slate-blue dark:text-platinum hover:border-gold-polished"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Filters Form */}
      <div className="w-full mb-6 sm:mb-8 rounded-2xl sm:rounded-3xl border border-navy-deep/10 dark:border-white/10 p-4 sm:p-5 liquid-glass-light dark:liquid-glass-dark shadow-xl">
        <form onSubmit={handleFilterSubmit} className="flex flex-col gap-3.5 sm:gap-4 w-full">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1">
                <Calendar className="w-3 h-3 text-gold-polished shrink-0" /> Start Date
              </label>
              <input
                type="date"
                aria-label="Start date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3.5 sm:px-4 py-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 text-sm sm:text-xs focus:outline-none focus:border-gold-polished transition-all"
              />
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1">
                <Calendar className="w-3 h-3 text-gold-polished shrink-0" /> End Date
              </label>
              <input
                type="date"
                aria-label="End date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3.5 sm:px-4 py-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 text-sm sm:text-xs focus:outline-none focus:border-gold-polished transition-all"
              />
            </div>

            {availableWorkplaces.length > 1 && (
              <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1 min-w-0">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1">
                  <Building2 className="w-3 h-3 text-gold-polished shrink-0" /> Workplace Facility
                </label>
                <select
                  aria-label="Filter by workplace facility"
                  value={selectedWorkplaceId}
                  onChange={(e) => setSelectedWorkplaceId(e.target.value)}
                  className="w-full truncate px-3.5 sm:px-4 py-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 text-sm sm:text-xs focus:outline-none focus:border-gold-polished transition-all"
                >
                  <option value="">All Permitted Workplaces</option>
                  {availableWorkplaces.map((wp) => (
                    <option key={wp.id} value={wp.id}>
                      {wp.address}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-3 sm:gap-4">
            <div className="w-full sm:flex-1 flex flex-col gap-1.5 min-w-0">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1">
                <Search className="w-3 h-3 text-gold-polished shrink-0" /> Search By Order ID or Customer
              </label>
              <div className="relative w-full">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Order ID, customer name, or email…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 sm:pl-11 pr-4 py-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 text-sm sm:text-xs focus:outline-none focus:border-gold-polished transition-all"
                />
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 w-full sm:w-auto shrink-0">
              <button
                type="submit"
                className="flex-1 sm:flex-none px-5 sm:px-6 py-2.5 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity flex items-center justify-center gap-2 shadow-md"
              >
                <Search className="w-3.5 h-3.5 shrink-0" /> Filter Orders
              </button>
              {(startDate ||
                endDate ||
                searchQuery ||
                selectedWorkplaceId ||
                selectedStatusTab !== "All") && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-4 py-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 text-xs font-semibold uppercase hover:bg-navy-deep/5 dark:hover:bg-white/5 transition-colors text-slate-blue dark:text-platinum shrink-0"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>
        </form>
      </div>

      {/* Orders Area */}
      <div className="flex-1 w-full flex flex-col justify-between min-w-0">
        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="py-24 flex items-center justify-center flex-col gap-3"
            >
              <RefreshCw className="w-8 h-8 text-gold-polished dark:text-gold-metallic animate-spin" />
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                Loading orders…
              </p>
            </motion.div>
          ) : error ? (
            <motion.div
              key="error"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="py-12 sm:py-16 max-w-md mx-auto w-full text-center"
            >
              <div className="liquid-glass-light dark:liquid-glass-dark border border-red-500/30 p-6 sm:p-8 rounded-3xl shadow-xl space-y-3">
                <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
                <p className="text-sm text-red-500 font-semibold break-words">{error}</p>
                <button
                  onClick={() => fetchOrders(currentPage)}
                  className="px-5 py-2.5 rounded-xl bg-gold-polished text-white text-xs font-bold uppercase tracking-wider shadow-md"
                >
                  Retry
                </button>
              </div>
            </motion.div>
          ) : orders.length === 0 ? (
            <div className="py-16 sm:py-20 text-center liquid-glass-light dark:liquid-glass-dark rounded-3xl border border-dashed border-navy-deep/10 dark:border-white/10 p-8 sm:p-12">
              <FileText className="w-12 h-12 text-slate-400 mx-auto mb-4 opacity-60" />
              <h3 className="text-lg font-bold mb-1">No Orders Found</h3>
              <p className="text-xs text-slate-400">
                Try adjusting your filters or tab selections.
              </p>
            </div>
          ) : (
            <div className="w-full space-y-4">
              {/* MOBILE STACKED CARD LIST (< md) */}
              <div className="md:hidden w-full overflow-hidden rounded-2xl border border-navy-deep/10 dark:border-white/10 liquid-glass-light dark:liquid-glass-dark shadow-xl divide-y divide-navy-deep/10 dark:divide-white/10">
                {orders.map((order) => (
                  <OrderCard
                    key={`mobile-${order.id}`}
                    order={order}
                    formatDate={formatDate}
                    getStatusBadge={getStatusBadge}
                    onInspect={() => router.push(`/admin/orders/${order.id}`)}
                    onViewLogs={() => handleFetchLogs(order.id)}
                    variant="list"
                  />
                ))}
              </div>

              {/* TABLET 2-COLUMN CARD GRID (md to lg) */}
              <div className="hidden md:grid lg:hidden grid-cols-2 gap-4 w-full">
                {orders.map((order) => (
                  <OrderCard
                    key={`tablet-${order.id}`}
                    order={order}
                    formatDate={formatDate}
                    getStatusBadge={getStatusBadge}
                    onInspect={() => router.push(`/admin/orders/${order.id}`)}
                    onViewLogs={() => handleFetchLogs(order.id)}
                    variant="grid"
                  />
                ))}
              </div>

              {/* DESKTOP FULL TABLE (lg+) */}
              <div className="hidden lg:block w-full overflow-hidden rounded-3xl border border-navy-deep/10 dark:border-white/10 liquid-glass-light dark:liquid-glass-dark shadow-2xl">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-navy-deep/10 dark:border-white/10 bg-navy-deep/[2%] dark:bg-white/[2%]">
                        <th className="px-4 xl:px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 whitespace-nowrap">
                          Order ID
                        </th>
                        <th className="px-4 xl:px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">
                          Customer
                        </th>
                        <th className="px-4 xl:px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 whitespace-nowrap">
                          Date Placed
                        </th>
                        <th className="px-4 xl:px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 whitespace-nowrap">
                          Status / Payment
                        </th>
                        <th className="px-4 xl:px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 text-right whitespace-nowrap">
                          Total
                        </th>
                        <th className="px-4 xl:px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 text-center whitespace-nowrap">
                          Logs
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((order, idx) => (
                        <motion.tr
                          key={order.id}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: idx * 0.02 }}
                          onClick={() => router.push(`/admin/orders/${order.id}`)}
                          className="border-b border-navy-deep/5 dark:border-white/5 last:border-0 hover:bg-navy-deep/[1%] dark:hover:bg-white/[1%] transition-colors group cursor-pointer"
                        >
                          <td className="px-4 xl:px-6 py-4 text-xs font-mono font-bold text-gold-polished selection:bg-gold-metallic/30 whitespace-nowrap">
                            #{order.id}
                          </td>
                          <td className="px-4 xl:px-6 py-4 max-w-[220px]">
                            <div className="flex flex-col min-w-0">
                              <span className="text-xs font-semibold text-navy-deep dark:text-alabaster truncate">
                                {order.customerName || "—"}
                              </span>
                              <span className="text-[10px] text-slate-400 truncate">
                                {order.customerEmail || "—"}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 xl:px-6 py-4 text-xs text-slate-blue dark:text-platinum font-medium whitespace-nowrap">
                            {formatDate(order.createdAt)}
                          </td>
                          <td className="px-4 xl:px-6 py-4">
                            <div className="flex flex-col items-start gap-1">
                              {getStatusBadge(order.status)}
                              {order.paymentDate && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-500/10 text-blue-500 border border-blue-500/20 whitespace-nowrap">
                                  <CreditCard className="w-3 h-3 shrink-0" /> Paid
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 xl:px-6 py-4 text-xs font-bold text-right text-navy-deep dark:text-alabaster whitespace-nowrap">
                            {order.currency}{" "}
                            {order.netAmount != null
                              ? Number(order.netAmount).toFixed(2)
                              : "Pending"}
                          </td>
                          <td className="px-4 xl:px-6 py-4 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleFetchLogs(order.id);
                              }}
                              aria-label={`View admin logs for order ${order.id}`}
                              className="p-2 rounded-xl border border-navy-deep/10 dark:border-white/10 hover:bg-gold-polished hover:text-white transition-colors"
                              title="View Admin Logs"
                            >
                              <History className="w-4 h-4" />
                            </button>
                          </td>
                        </motion.tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </AnimatePresence>

        {/* Pagination */}
        {!loading && !error && meta.totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 mt-6 sm:mt-8 pt-4 border-t border-navy-deep/5 dark:border-white/5 w-full">
            <span className="text-xs font-medium text-slate-blue dark:text-platinum opacity-70 text-center sm:text-left">
              Page <b>{meta.page}</b> of {meta.totalPages} ({meta.totalCount} total orders)
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={currentPage === 1}
                aria-label="Previous page"
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                className="p-2.5 sm:p-2 rounded-xl border border-navy-deep/10 dark:border-white/10 text-slate-blue dark:text-platinum disabled:opacity-40 hover:bg-gold-metallic/5 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={currentPage === meta.totalPages}
                aria-label="Next page"
                onClick={() => setCurrentPage((prev) => Math.min(prev + 1, meta.totalPages))}
                className="p-2.5 sm:p-2 rounded-xl border border-navy-deep/10 dark:border-white/10 text-slate-blue dark:text-platinum disabled:opacity-40 hover:bg-gold-metallic/5 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Admin Logs Modal */}
      {selectedOrderId && (
        <div
          onClick={() => setSelectedOrderId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/50 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white dark:bg-navy-deep rounded-2xl sm:rounded-3xl border border-navy-deep/10 dark:border-white/10 p-4 sm:p-6 shadow-2xl relative max-h-[90vh] sm:max-h-[80vh] flex flex-col overflow-hidden"
          >
            <div className="flex justify-between items-start gap-3 pb-3.5 sm:pb-4 border-b border-navy-deep/10 dark:border-white/10 shrink-0">
              <h3 className="text-sm sm:text-base font-black uppercase flex items-center gap-2 min-w-0 break-all">
                <ShieldCheck className="w-5 h-5 text-gold-polished shrink-0" />
                <span>Admin Logs #{selectedOrderId}</span>
              </h3>
              <button
                onClick={() => setSelectedOrderId(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-full hover:bg-navy-deep/5 dark:hover:bg-white/5 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3 min-h-0">
              {logsLoading ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
                  Loading logs...
                </div>
              ) : logs.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  No admin logs recorded for this order.
                </p>
              ) : (
                logs.map((log, index) => (
                  <div
                    key={index}
                    className="p-3.5 rounded-2xl bg-navy-deep/[2%] dark:bg-white/[2%] border border-navy-deep/10 dark:border-white/10 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5 font-bold">
                      <span className="break-words">{log.adminName}</span>
                      <span className="text-[10px] text-gold-polished font-mono break-all">
                        {log.action}
                      </span>
                    </div>
                    {log.workplace && log.workplace.length > 0 && (
                      <p className="text-[10px] opacity-60 break-words">
                        Workplace: {log.workplace.join(", ")}
                      </p>
                    )}
                    <p className="text-slate-blue dark:text-platinum mt-1 break-words">
                      {log.details}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function OrderCard({
  order,
  formatDate,
  getStatusBadge,
  onInspect,
  onViewLogs,
  variant,
}: {
  order: Order;
  formatDate: (d: string) => string;
  getStatusBadge: (status: string) => React.ReactNode;
  onInspect: () => void;
  onViewLogs: () => void;
  variant: "list" | "grid";
}) {
  const containerClass =
    variant === "grid"
      ? "liquid-glass-light dark:liquid-glass-dark rounded-2xl border border-navy-deep/10 dark:border-white/10 p-4 shadow-lg hover:border-gold-polished/40 transition-all flex flex-col justify-between gap-3 cursor-pointer min-w-0"
      : "p-4 hover:bg-navy-deep/[2%] dark:hover:bg-white/[2%] transition-colors flex flex-col gap-2.5 cursor-pointer min-w-0";

  return (
    <div onClick={onInspect} className={containerClass}>
      <div className="space-y-2.5 min-w-0">
        {/* Top Row: ID + Total */}
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-mono font-bold text-gold-polished break-all min-w-0">
            #{order.id}
          </span>
          <span className="text-sm font-black text-navy-deep dark:text-alabaster shrink-0 whitespace-nowrap">
            {order.currency}{" "}
            {order.netAmount != null ? Number(order.netAmount).toFixed(2) : "Pending"}
          </span>
        </div>

        {/* Customer Info */}
        <div className="min-w-0">
          <p className="text-xs font-semibold text-navy-deep dark:text-alabaster truncate">
            {order.customerName || "—"}
          </p>
          <p className="text-[11px] text-slate-400 truncate">
            {order.customerEmail || "—"}
          </p>
        </div>

        {/* Status + Paid Badge */}
        <div className="flex flex-wrap items-center gap-1.5">
          {getStatusBadge(order.status)}
          {order.paymentDate && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-500/10 text-blue-500 border border-blue-500/20 whitespace-nowrap">
              <CreditCard className="w-3 h-3 shrink-0" /> Paid
            </span>
          )}
        </div>
      </div>

      {/* Bottom Row: Date + Logs Action */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-navy-deep/5 dark:border-white/5 text-[11px] text-slate-blue dark:text-platinum">
        <span className="inline-flex items-center gap-1 opacity-80">
          <Calendar className="w-3 h-3 opacity-60 shrink-0" />
          {formatDate(order.createdAt)}
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onViewLogs();
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-navy-deep/10 dark:border-white/10 hover:bg-gold-polished hover:text-white transition-colors text-[10px] font-bold uppercase shrink-0"
          title="View Admin Logs"
        >
          <History className="w-3.5 h-3.5 shrink-0" /> Logs
        </button>
      </div>
    </div>
  );
}