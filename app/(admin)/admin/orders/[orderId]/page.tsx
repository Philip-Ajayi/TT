// app/(admin)/orders/[orderId]/page.tsx
'use client';

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Swiper, SwiperSlide } from "swiper/react";
import { Pagination } from "swiper/modules";
import {
  ArrowLeft,
  RefreshCw,
  AlertCircle,
  Clock,
  CheckCircle2,
  Package,
  FileText,
  Phone,
  Calendar,
  CreditCard,
  Tag,
  Edit,
  ChevronLeft,
  ChevronRight,
  Printer,
  Send,
  Check,
  Building2,
  ShieldCheck,
  Truck,
} from "lucide-react";
import OrderEditModal from "@/components/admin/edit";

import "swiper/css";
import "swiper/css/pagination";

interface SubOrder {
  id: string;
  name: string;
  quantity: number;
  finalPrice: number | null;
  status: string | null;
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
  status: string;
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
  customerEmail?: string | null;
  companyAddress?: string | null;
  companyAddressId?: string | null;
  invoiceIssued: boolean;
}

function hasPendingTotal(order: OrderDetail | null): boolean {
  if (!order) return true;
  return (
    order.netAmount == null ||
    order.totalServiceAmount == null ||
    order.deliveryGroups.some((dg) =>
      dg.subOrders.some((so) => so.finalPrice == null)
    )
  );
}

export default function AdminOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const orderId = params?.orderId as string;

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState<boolean>(false);
  const [confirmingOrder, setConfirmingOrder] = useState<boolean>(false);
  const [sendingInvoice, setSendingInvoice] = useState<boolean>(false);

  const isTotalPending = hasPendingTotal(order);
  const canConfirmOrder = !!order && order.status === 'Initiated' && !isTotalPending;

  const fetchOrderDetails = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/orders/${orderId}`);
      if (!res.ok) {
        if (res.status === 404) throw new Error("Order not found.");
        throw new Error("Failed to load order details.");
      }
      const data = await res.json();
      setOrder(data);
    } catch (err: any) {
      setError(err.message || "Failed to load order.");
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

  const handleConfirmOrder = async () => {
    if (!order || !canConfirmOrder) return;
    const confirmed = window.confirm(
      `Warning: Confirming order #${order.id} will lock the initial pricing structure and notify the customer that their order is confirmed and ready for payment. Proceed?`
    );
    if (!confirmed) return;

    try {
      setConfirmingOrder(true);
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: 'order',
          explicitStatus: 'Confirmed',
        }),
      });

      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.message || 'Failed to confirm order');
      }

      await fetchOrderDetails();
    } catch (err: any) {
      alert(err.message || 'Error confirming order');
    } finally {
      setConfirmingOrder(false);
    }
  };

  const handleSendInvoiceEmail = async () => {
    if (!order) return;
    try {
      setSendingInvoice(true);
      const res = await fetch(`/api/orders/${orderId}/invoice`, {
        method: 'POST',
      });

      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.message || 'Failed to dispatch invoice');
      }

      alert(`Invoice email successfully sent to ${order.customerEmail}`);
      await fetchOrderDetails();
    } catch (err: any) {
      alert(err.message || 'Failed to send invoice');
    } finally {
      setSendingInvoice(false);
    }
  };

  const handleStatusChange = async (
    targetType: 'order' | 'deliveryGroup' | 'subOrder',
    targetId?: string,
    direction?: 'next' | 'prev'
  ) => {
    const confirmed = window.confirm(
      `Are you sure you want to change the status of this ${targetType}?`
    );
    if (!confirmed) return;

    try {
      setUpdatingStatus(true);
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType,
          targetId,
          direction,
        }),
      });

      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.message || 'Failed to update status');
      }

      await fetchOrderDetails();
    } catch (e: any) {
      alert(e.message || 'Status update failed');
    } finally {
      setUpdatingStatus(false);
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
    if (s === 'delivered') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase bg-green-500/10 text-green-500 border border-green-500/20 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Delivered
        </span>
      );
    }
    if (s === 'confirmed') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase bg-blue-500/10 text-blue-500 border border-blue-500/20 whitespace-nowrap">
          <Check className="w-3.5 h-3.5 shrink-0" /> Confirmed
        </span>
      );
    }
    if (s === 'processing' || s === 'processed') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase bg-amber-500/10 text-amber-500 border border-amber-500/20 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0 animate-pulse" /> {status}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase bg-navy-deep/10 dark:bg-white/10 text-slate-blue dark:text-platinum whitespace-nowrap">
        {status}
      </span>
    );
  };

  return (
    <div className="w-full pt-24 sm:pt-32 pb-16 sm:pb-24 px-3 sm:px-6 lg:px-8 max-w-7xl mx-auto flex-1 flex flex-col">
      <div className="mb-6 sm:mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <button
          onClick={() => router.back()}
          className="group inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-blue dark:text-platinum hover:text-gold-polished transition-colors self-start"
        >
          <ArrowLeft className="w-4 h-4 transform group-hover:-translate-x-0.5 transition-transform shrink-0" />
          Back to Orders
        </button>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
          {canConfirmOrder && (
            <button
              onClick={handleConfirmOrder}
              disabled={confirmingOrder}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold uppercase tracking-wider shadow-md transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {confirmingOrder ? (
                <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Check className="w-4 h-4 shrink-0" />
              )}
              Confirm Order
            </button>
          )}

          {order && ['Initiated', 'Confirmed'].includes(order.status) && (
            <button
              onClick={() => setIsEditModalOpen(true)}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl bg-gold-polished text-white text-xs font-bold uppercase tracking-wider shadow-md hover:bg-gold-metallic transition-colors whitespace-nowrap"
            >
              <Edit className="w-4 h-4 shrink-0" />
              Edit Order
            </button>
          )}

          {order &&
            ['Confirmed', 'Paid', 'Processing', 'Processed', 'Delivered'].includes(
              order.status
            ) && (
              <>
                <button
                  onClick={() => window.open(`/api/orders/${order.id}/invoice-pdf`, '_blank')}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl border border-navy-deep/10 dark:border-white/10 text-xs font-bold uppercase hover:bg-gold-polished hover:text-white transition-all shadow-sm whitespace-nowrap"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  Print Invoice
                </button>
                <button
                  onClick={handleSendInvoiceEmail}
                  disabled={sendingInvoice}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-navy-deep/5 dark:bg-white/5 text-xs font-bold uppercase hover:bg-gold-polished hover:text-white transition-all shadow-sm disabled:opacity-50 whitespace-nowrap"
                >
                  {sendingInvoice ? (
                    <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Send className="w-4 h-4 shrink-0" />
                  )}
                  Email Invoice
                </button>
              </>
            )}
        </div>
      </div>

      {order && order.status === 'Initiated' && isTotalPending && (
        <div className="mb-6 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 text-xs font-semibold flex items-start sm:items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
          <span>
            This order still has pending item pricing. Click <b>Edit Order</b> to set all item prices before confirming.
          </span>
        </div>
      )}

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
                className="px-5 py-2.5 rounded-xl bg-gold-polished text-white text-xs font-bold uppercase tracking-wider shadow-md"
              >
                Retry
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
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-navy-deep/10 dark:border-white/10 pb-5 sm:pb-6">
              <div className="min-w-0 w-full md:w-auto">
                <div className="flex items-center gap-2 sm:gap-3 mb-2 flex-wrap">
                  <span className="text-xs font-mono font-bold tracking-wider px-2.5 py-1 rounded-lg bg-navy-deep/5 dark:bg-white/5 break-all">
                    #{order.id.toUpperCase()}
                  </span>
                  {getStatusBadge(order.status)}
                  {order.paymentDate && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase bg-blue-500/10 text-blue-500 border border-blue-500/20 whitespace-nowrap">
                      <CreditCard className="w-3.5 h-3.5 shrink-0" /> Order Paid
                    </span>
                  )}
                  {order.invoiceIssued && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase bg-purple-500/10 text-purple-500 border border-purple-500/20 whitespace-nowrap">
                      <FileText className="w-3.5 h-3.5 shrink-0" /> Invoice Issued
                    </span>
                  )}
                </div>

                {['Paid', 'Processing', 'Processed', 'Delivered'].includes(order.status) && (
                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    <span className="text-xs font-semibold">Change Pipeline Status:</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        disabled={updatingStatus}
                        aria-label="Revert order status"
                        onClick={() => handleStatusChange('order', undefined, 'prev')}
                        className="p-2 sm:p-1.5 rounded-lg bg-navy-deep/10 dark:bg-white/10 hover:bg-gold-polished hover:text-white transition-colors disabled:opacity-40"
                        title="Revert Status"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        disabled={updatingStatus}
                        aria-label="Advance order status"
                        onClick={() => handleStatusChange('order', undefined, 'next')}
                        className="p-2 sm:p-1.5 rounded-lg bg-navy-deep/10 dark:bg-white/10 hover:bg-gold-polished hover:text-white transition-colors disabled:opacity-40"
                        title="Advance Status"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="text-left md:text-right min-w-0 shrink-0">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">
                  Net Total
                </p>
                <p className="text-xl sm:text-2xl font-black text-navy-deep dark:text-alabaster break-words">
                  {order.currency}{' '}
                  {order.netAmount != null ? Number(order.netAmount).toFixed(2) : 'Pending'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              <div className="lg:col-span-8 space-y-4 sm:space-y-6 min-w-0">
                <h2 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-2">
                  <Package className="w-4 h-4 text-gold-polished shrink-0" /> Laundry Groupings
                </h2>

                <div className="hidden md:flex flex-col gap-6">
                  {order.deliveryGroups.map((group) => (
                    <div key={group.id} className="w-full">
                      {renderDeliveryGroupCard(group, order.currency, handleStatusChange, updatingStatus)}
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
                        {renderDeliveryGroupCard(group, order.currency, handleStatusChange, updatingStatus)}
                      </SwiperSlide>
                    ))}
                  </Swiper>
                </div>
              </div>

              <div className="lg:col-span-4 space-y-5 sm:space-y-6 lg:sticky lg:top-28 min-w-0">
                <div className="liquid-glass-light dark:liquid-glass-dark border border-navy-deep/10 dark:border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xl space-y-4">
                  <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">
                    Order Information
                  </h3>

                  <div className="space-y-3 text-xs">
                    {order.customerName && (
                      <div className="flex justify-between items-start gap-3 py-2 border-b border-navy-deep/10 dark:border-white/10">
                        <span className="font-semibold opacity-70 shrink-0">Customer Name</span>
                        <span className="font-bold text-right break-words min-w-0">
                          {order.customerName}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-col py-2 border-b border-navy-deep/10 dark:border-white/10 gap-1">
                      <span className="font-semibold opacity-70 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-gold-polished shrink-0" /> Processing Facility
                      </span>
                      <span className="font-semibold text-navy-deep dark:text-alabaster pl-5 break-words">
                        {order.companyAddress || "Company Headquarters (Default)"}
                      </span>
                    </div>

                    <div className="flex justify-between items-start gap-3 py-2 border-b border-navy-deep/10 dark:border-white/10">
                      <span className="font-semibold opacity-70 flex items-center gap-1.5 shrink-0">
                        <Calendar className="w-3.5 h-3.5 shrink-0" /> Order Date
                      </span>
                      <span className="font-medium text-right">
                        {new Date(order.createdAt).toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric',
                        })}
                      </span>
                    </div>

                    {order.phoneNumber && (
                      <div className="flex justify-between items-center gap-3 py-2 border-b border-navy-deep/10 dark:border-white/10">
                        <span className="font-semibold opacity-70 flex items-center gap-1.5 shrink-0">
                          <Phone className="w-3.5 h-3.5 shrink-0" /> Phone
                        </span>
                        <span className="font-mono text-right break-all">{order.phoneNumber}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="liquid-glass-light dark:liquid-glass-dark border border-navy-deep/10 dark:border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xl space-y-4">
                  <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 shrink-0" /> Payment Summary
                  </h3>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between items-center gap-2 opacity-80">
                      <span>Service Total</span>
                      <span className="font-semibold shrink-0 whitespace-nowrap">
                        {order.currency} {formatPrice(order.totalServiceAmount, true)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center gap-2 opacity-80">
                      <span>Pickup Delivery Fee</span>
                      <span className="font-semibold shrink-0 whitespace-nowrap">
                        {order.currency} {formatPrice(order.totalPickDeliveryFee, false)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center gap-2 opacity-80">
                      <span>Return Delivery Fee</span>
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
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {isEditModalOpen && (
        <OrderEditModal
          orderId={orderId}
          onClose={() => setIsEditModalOpen(false)}
          onUpdate={() => {
            setIsEditModalOpen(false);
            fetchOrderDetails();
          }}
        />
      )}
    </div>
  );
}

function renderDeliveryGroupCard(
  group: DeliveryGroup,
  currency: string,
  onStatusChange: (type: 'deliveryGroup' | 'subOrder', id: string, direction?: 'next' | 'prev') => void,
  disabled: boolean
) {
  return (
    <div className="liquid-glass-light dark:liquid-glass-dark border border-navy-deep/10 dark:border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-lg space-y-4 h-full flex flex-col justify-between">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2.5 border-b border-navy-deep/10 dark:border-white/10 pb-3">
          <div className="min-w-0">
            <span className="inline-block text-[10px] font-black uppercase tracking-widest bg-gold-polished/10 text-gold-polished px-2 py-0.5 rounded">
              {group.deliveryMode} Delivery
            </span>
            <h4 className="text-sm font-bold mt-1.5 break-words">{group.processingRuleName}</h4>
          </div>
          <div className="sm:text-right shrink-0">
            <span className="text-[11px] sm:text-xs font-mono text-slate-400 block mb-1 break-all">
              Bag #{group.id}
            </span>
            {group.status && (
              <div className="flex items-center sm:justify-end gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase">{group.status}</span>
                <button
                  disabled={disabled}
                  aria-label="Revert bag status"
                  onClick={() => onStatusChange('deliveryGroup', group.id, 'prev')}
                  className="p-1.5 sm:p-1 rounded bg-navy-deep/10 dark:bg-white/10 hover:bg-gold-polished hover:text-white transition-colors disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                </button>
                <button
                  disabled={disabled}
                  aria-label="Advance bag status"
                  onClick={() => onStatusChange('deliveryGroup', group.id, 'next')}
                  className="p-1.5 sm:p-1 rounded bg-navy-deep/10 dark:bg-white/10 hover:bg-gold-polished hover:text-white transition-colors disabled:opacity-40"
                >
                  <ChevronRight className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Verification Codes for Dispatch / Staff */}
        {(group.pickdeliverycode || group.returndeliverycode) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {group.pickdeliverycode && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 block flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> Pickup Security Code
                </span>
                <span className="font-mono font-black text-sm tracking-widest">{group.pickdeliverycode}</span>
              </div>
            )}
            {group.returndeliverycode && (
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 block flex items-center gap-1">
                  <Truck className="w-3 h-3" /> Return Delivery Code
                </span>
                <span className="font-mono font-black text-sm tracking-widest">{group.returndeliverycode}</span>
              </div>
            )}
          </div>
        )}

        <div className="space-y-2.5">
          {group.subOrders.map((so) => (
            <div
              key={so.id}
              className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 sm:gap-3 text-xs"
            >
              <span className="font-medium break-words min-w-0">
                {so.name} <span className="text-slate-400">× {so.quantity}</span>
              </span>
              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                {so.status && (
                  <span className="text-[10px] text-slate-400 font-mono">[{so.status}]</span>
                )}
                <span className="font-mono whitespace-nowrap">
                  {so.finalPrice != null ? `${currency} ${Number(so.finalPrice).toFixed(2)}` : 'Pending'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-navy-deep/10 dark:border-white/10 text-xs text-slate-400">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase mb-0.5">Pickup</p>
          <p className="text-navy-deep dark:text-alabaster font-medium break-words">
            {group.pickLocation || "Store Drop-off"}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase mb-0.5">Return</p>
          <p className="text-navy-deep dark:text-alabaster font-medium break-words">
            {group.returnLocation || "Store Pickup"}
          </p>
        </div>
      </div>
    </div>
  );
}