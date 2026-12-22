// app/(customer)/orders/[orderId]/page.tsx
'use client';

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Swiper, SwiperSlide } from "swiper/react";
import { Pagination } from "swiper/modules";
import {
  ArrowLeft,
  RefreshCw,
  Clock,
  CheckCircle2,
  Package,
  CreditCard,
  Tag,
  Printer,
  Check,
  Building2,
  AlertCircle,
  ShieldCheck,
  Truck,
} from "lucide-react";

import "swiper/css";
import "swiper/css/pagination";

interface SubOrder {
  name: string;
  quantity: number;
  finalPrice: number | null;
}

interface DeliveryGroup {
  id: string;
  deliveryMode: string;
  processingRuleName: string;
  pickdeliveryfee: number;
  returndeliveryfee: number;
  pickdeliverycode: string | null;
  returndeliverycode: string | null;
  status: string | null;
  pickLocation: string | null;
  returnLocation: string | null;
  subOrders: SubOrder[];
}

interface OrderDetail {
  id: string;
  createdAt: string;
  status: string | null;
  currency: string;
  phoneNumber: string | null;
  totalServiceAmount: number | null;
  totalPickDeliveryFee: number | null;
  totalReturnDeliveryFee: number | null;
  totalAmount: number | null;
  discountAmount: number | null;
  netAmount: number | null;
  paymentDate?: string | null;
  deliveryGroups: DeliveryGroup[];
  customerName?: string | null;
  companyAddress?: string | null;
  invoiceIssued: boolean;
}

export default function CustomerOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const orderId = params?.orderId as string;

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  const fetchOrderDetails = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/orders/${orderId}`);
      if (!res.ok) {
        if (res.status === 404)
          throw new Error("We couldn't find this order.");
        throw new Error("Something went wrong while fetching your order details.");
      }
      const data = await res.json();
      setOrder(data);
    } catch (err: any) {
      setError(err.message || "An unexpected error happened.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (orderId) {
      fetchOrderDetails();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  const handlePayNow = async () => {
    if (!order) return;
    try {
      setPaying(true);
      const res = await fetch(`/api/orders/${orderId}/pay`, {
        method: "POST",
      });

      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.message || "Payment transaction simulation failed.");
      }

      alert("Payment successful! Your order status is now Paid and processing will begin.");
      fetchOrderDetails();
    } catch (err: any) {
      alert(err.message || "Payment simulation error.");
    } finally {
      setPaying(false);
    }
  };

  const formatPrice = (value: number | null, showPending = false) => {
    if (value === null || value === undefined) {
      return showPending ? 'Pending' : '0.00';
    }
    return Number(value).toFixed(2);
  };

  const getStatusBadge = (status: string | null) => {
    if (!status) return null;
    const s = status.toLowerCase();

    if (s === 'completed' || s === 'delivered') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase leading-tight bg-green-500/10 text-green-500 border border-green-500/20 max-w-full">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Delivered
        </span>
      );
    }

    if (s === 'confirmed') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase leading-tight bg-blue-500/10 text-blue-500 border border-blue-500/20 max-w-full">
          <Check className="w-3.5 h-3.5 shrink-0" /> <span>Confirmed - Ready For Payment</span>
        </span>
      );
    }

    if (s === 'paid') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase leading-tight bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 max-w-full">
          <CreditCard className="w-3.5 h-3.5 shrink-0" /> Paid
        </span>
      );
    }

    if (s === 'processing' || s === 'processed') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase leading-tight bg-amber-500/10 text-amber-500 border border-amber-500/20 max-w-full">
          <Clock className="w-3.5 h-3.5 shrink-0 animate-pulse" /> {status}
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase leading-tight bg-navy-deep/10 dark:bg-white/10 text-slate-blue dark:text-platinum max-w-full">
        {status}
      </span>
    );
  };

  return (
    <div className="w-full pt-24 sm:pt-32 pb-16 sm:pb-24 px-3 sm:px-6 lg:px-8 max-w-7xl mx-auto flex-1 flex flex-col">
      <div className="mb-6 sm:mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <button
          onClick={() => router.back()}
          className="group inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-blue dark:text-platinum hover:text-gold-polished transition-colors self-start"
        >
          <ArrowLeft className="w-4 h-4 transform group-hover:-translate-x-0.5 transition-transform shrink-0" />
          Back to Orders
        </button>

        {order && ['Confirmed', 'Paid', 'Processing', 'Processed', 'Delivered'].includes(order.status || '') && (
          <button
            onClick={() => window.open(`/api/orders/${order.id}/invoice-pdf`, '_blank')}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl border border-navy-deep/10 dark:border-white/10 text-xs font-bold uppercase hover:bg-gold-polished hover:text-white transition-all shadow-sm shrink-0"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            Download Invoice PDF
          </button>
        )}
      </div>

      <AnimatePresence mode="wait">
        {loading ? (
          <div className="py-24 sm:py-32 flex-1 flex items-center justify-center flex-col gap-3">
            <RefreshCw className="w-8 h-8 text-gold-polished animate-spin" />
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
              Loading order details...
            </p>
          </div>
        ) : error ? (
          <div className="py-12 sm:py-16 max-w-md mx-auto w-full text-center">
            <div className="liquid-glass-light dark:liquid-glass-dark border border-red-500/30 p-6 sm:p-8 rounded-3xl shadow-xl space-y-3">
              <AlertCircle className="w-9 h-9 text-red-500 mx-auto" />
              <p className="text-sm text-red-500 font-bold break-words">{error}</p>
              <button
                onClick={fetchOrderDetails}
                className="px-5 py-2 rounded-xl bg-gold-polished text-white text-xs font-bold uppercase tracking-wider shadow-md"
              >
                Try Again
              </button>
            </div>
          </div>
        ) : order ? (
          <motion.div
            key="content"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full space-y-6 sm:space-y-8"
          >
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-navy-deep/10 dark:border-white/10 pb-5 sm:pb-6">
              <div className="min-w-0 w-full md:w-auto">
                <div className="flex items-center gap-2 sm:gap-3 mb-2 flex-wrap">
                  <span className="text-xs font-mono font-bold tracking-wider px-2.5 py-1 rounded-lg bg-navy-deep/5 dark:bg-white/5 text-navy-deep dark:text-alabaster break-all">
                    #{order.id.toUpperCase()}
                  </span>
                  {getStatusBadge(order.status)}
                </div>
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black uppercase tracking-tight">
                  Order{" "}
                  <span className="bg-gradient-to-r from-gold-polished via-gold-metallic to-gold-pastel bg-clip-text text-transparent">
                    Details
                  </span>
                </h1>
              </div>

              <div className="text-left md:text-right min-w-0 shrink-0">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">
                  Total Payable
                </p>
                <p className="text-xl sm:text-2xl font-black text-navy-deep dark:text-alabaster break-words">
                  {order.currency}{' '}
                  {order.netAmount != null ? Number(order.netAmount).toFixed(2) : 'Pending'}
                </p>
              </div>
            </div>

            {/* Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              {/* Laundry Items */}
              <div className="lg:col-span-8 space-y-4 sm:space-y-6 min-w-0">
                <h2 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-2">
                  <Package className="w-4 h-4 text-gold-polished shrink-0" /> Laundry Groupings
                </h2>

                <div className="hidden md:flex flex-col gap-6">
                  {order.deliveryGroups.map((group) => (
                    <div key={group.id} className="w-full">
                      {renderDeliveryGroupCard(group, order.currency, order.status)}
                    </div>
                  ))}
                </div>

                <div className="block md:hidden w-full overflow-hidden">
                  <Swiper
                    modules={[Pagination]}
                    spaceBetween={12}
                    slidesPerView={1}
                    pagination={{ clickable: true, dynamicBullets: true }}
                    className={order.deliveryGroups.length > 1 ? "!pb-10" : ""}
                  >
                    {order.deliveryGroups.map((group) => (
                      <SwiperSlide key={group.id} className="!h-auto">
                        {renderDeliveryGroupCard(group, order.currency, order.status)}
                      </SwiperSlide>
                    ))}
                  </Swiper>
                </div>
              </div>

              {/* Sidebar */}
              <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-28 min-w-0">
                <div className="liquid-glass-light dark:liquid-glass-dark border border-navy-deep/10 dark:border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xl space-y-4">
                  <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 shrink-0" /> Order Summary
                  </h3>

                  <div className="space-y-2 text-xs">
                    <div className="flex flex-col py-2 border-b border-navy-deep/10 dark:border-white/10 gap-1">
                      <span className="font-semibold opacity-70 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-gold-polished shrink-0" /> Processing Facility
                      </span>
                      <span className="font-semibold text-navy-deep dark:text-alabaster pl-5 break-words">
                        {order.companyAddress || "Company Headquarters (Default)"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center gap-2 opacity-80 pt-1">
                      <span>Service Total</span>
                      <span className="font-semibold shrink-0 whitespace-nowrap">
                        {order.currency} {formatPrice(order.totalServiceAmount, true)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center gap-2 opacity-80">
                      <span>Pickup Fee</span>
                      <span className="font-semibold shrink-0 whitespace-nowrap">
                        {order.currency} {formatPrice(order.totalPickDeliveryFee, false)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center gap-2 opacity-80">
                      <span>Return Fee</span>
                      <span className="font-semibold shrink-0 whitespace-nowrap">
                        {order.currency} {formatPrice(order.totalReturnDeliveryFee, false)}
                      </span>
                    </div>

                    {order.discountAmount != null && order.discountAmount > 0 && (
                      <div className="flex justify-between items-center gap-2 text-green-500 font-medium bg-green-500/5 px-2.5 py-1.5 rounded-lg border border-green-500/10">
                        <span className="flex items-center gap-1">
                          <Tag className="w-3 h-3 shrink-0" /> Discount
                        </span>
                        <span className="shrink-0 whitespace-nowrap">
                          -{order.currency} {Number(order.discountAmount).toFixed(2)}
                        </span>
                      </div>
                    )}

                    <div className="h-px bg-navy-deep/10 dark:border-white/10 my-3" />

                    <div className="flex flex-wrap justify-between items-baseline gap-2 pt-1">
                      <span className="text-sm font-bold uppercase">Net Amount</span>
                      <span className="text-lg sm:text-xl font-black text-gold-polished dark:text-gold-metallic break-words">
                        {order.currency} {order.netAmount != null ? Number(order.netAmount).toFixed(2) : 'Pending'}
                      </span>
                    </div>

                    {order.status === 'Confirmed' && !order.paymentDate && (
                      <div className="pt-4">
                        <button
                          onClick={handlePayNow}
                          disabled={paying}
                          className="w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold uppercase tracking-wider shadow-lg transition-all disabled:opacity-50"
                        >
                          <CreditCard className="w-4 h-4 shrink-0" />
                          {paying ? "Processing Payment..." : "Pay Now (Demo)"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function renderDeliveryGroupCard(group: DeliveryGroup, currency: string, orderStatus: string | null) {
  // Shown ONLY if order is Initiated
  const showPickCode = orderStatus === 'Initiated' && !!group.pickdeliverycode;
  const showReturnCode = !!group.returndeliverycode;

  return (
    <div className="liquid-glass-light dark:liquid-glass-dark border border-navy-deep/10 dark:border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-lg space-y-4 h-full flex flex-col justify-between">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2 border-b border-navy-deep/10 dark:border-white/10 pb-3">
          <div className="min-w-0">
            <span className="inline-block text-[10px] font-black uppercase tracking-widest bg-gold-polished/10 text-gold-polished px-2 py-0.5 rounded">
              {group.deliveryMode} Delivery
            </span>
            <h4 className="text-sm font-bold mt-1.5 break-words">{group.processingRuleName}</h4>
          </div>
          <span className="text-[11px] sm:text-xs font-mono text-slate-400 break-all sm:text-right sm:shrink-0">
            Bag #{group.id}
          </span>
        </div>

        {/* Pickup Security Code (ONLY if order is Initiated) */}
        {showPickCode && (
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Pickup Verification Code
              </span>
              <span className="text-base font-mono font-black text-navy-deep dark:text-alabaster tracking-widest">
                {group.pickdeliverycode}
              </span>
            </div>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 sm:text-right">
              Show to dispatch rider upon item pickup
            </span>
          </div>
        )}

        {/* Return Delivery Security Code */}
        {showReturnCode && (
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <Truck className="w-3.5 h-3.5" /> Return Delivery Code
              </span>
              <span className="text-base font-mono font-black text-navy-deep dark:text-alabaster tracking-widest">
                {group.returndeliverycode}
              </span>
            </div>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 sm:text-right">
              Provide this code when receiving your delivered laundry
            </span>
          </div>
        )}

        <div className="space-y-2.5">
          {group.subOrders.map((so, idx) => (
            <div key={idx} className="flex justify-between items-start gap-3 text-xs">
              <span className="font-medium break-words min-w-0">
                {so.name} <span className="text-slate-400">× {so.quantity}</span>
              </span>
              <span className="font-mono shrink-0 whitespace-nowrap">
                {so.finalPrice != null ? `${currency} ${Number(so.finalPrice).toFixed(2)}` : 'Pending'}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-navy-deep/10 dark:border-white/10 text-xs text-slate-400">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase mb-0.5">Pickup Location</p>
          <p className="text-navy-deep dark:text-alabaster font-medium break-words">
            {group.pickLocation || "Store Drop-off"}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase mb-0.5">Return Location</p>
          <p className="text-navy-deep dark:text-alabaster font-medium break-words">
            {group.returnLocation || "Store Pickup"}
          </p>
        </div>
      </div>
    </div>
  );
}