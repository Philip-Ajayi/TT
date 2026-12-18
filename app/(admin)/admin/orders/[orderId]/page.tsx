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
  companyAddress?: string | null; // 👈 Readable Company Facility Address
  companyAddressId?: string | null;
  invoiceIssued: boolean;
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
  }, [orderId]);

  // Confirm order action (Initiated -> Confirmed)
  const handleConfirmOrder = async () => {
    if (!order) return;
    const confirmed = window.confirm(
      `Warning: Confirming order #${order.id} will lock the initial pricing structure and notify the customer that their order is confirmed and ready for payment. This cannot be undone. Proceed?`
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

  // Send Invoice Email to Customer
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

  // Status Update (Processing <-> Processed <-> Delivered)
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
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase bg-green-500/10 text-green-500 border border-green-500/20">
          <CheckCircle2 className="w-3.5 h-3.5" /> Delivered
        </span>
      );
    }
    if (s === 'confirmed') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase bg-blue-500/10 text-blue-500 border border-blue-500/20">
          <Check className="w-3.5 h-3.5" /> Confirmed
        </span>
      );
    }
    if (s === 'processing' || s === 'processed') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase bg-amber-500/10 text-amber-500 border border-amber-500/20">
          <Clock className="w-3.5 h-3.5 animate-pulse" /> {status}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase bg-navy-deep/10 dark:bg-white/10 text-slate-blue dark:text-platinum">
        {status}
      </span>
    );
  };

  return (
    <div className="w-full pt-32 pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex-1 flex flex-col">
      {/* Top Controls Bar */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <button
          onClick={() => router.back()}
          className="group inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-blue dark:text-platinum hover:text-gold-polished transition-colors"
        >
          <ArrowLeft className="w-4 h-4 transform group-hover:-translate-x-0.5 transition-transform" />
          Back to Orders
        </button>

        <div className="flex items-center gap-3">
          {/* CONFIRM ORDER BUTTON: Shown strictly if status is Initiated */}
          {order?.status === 'Initiated' && (
            <button
              onClick={handleConfirmOrder}
              disabled={confirmingOrder}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold uppercase tracking-wider shadow-md transition-colors disabled:opacity-50"
            >
              {confirmingOrder ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Confirm Order
            </button>
          )}

          {/* EDIT BUTTON: Shown strictly if status is Initiated or Confirmed */}
          {order && ['Initiated', 'Confirmed'].includes(order.status) && (
            <button
              onClick={() => setIsEditModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gold-polished text-white text-xs font-bold uppercase tracking-wider shadow-md hover:bg-gold-metallic transition-colors"
            >
              <Edit className="w-4 h-4" />
              Edit Order
            </button>
          )}

          {/* INVOICE ACTIONS: Available once Confirmed or Paid */}
          {order && ['Confirmed', 'Paid', 'Processing', 'Processed', 'Delivered'].includes(order.status) && (
            <>
              <button
                onClick={() => window.open(`/api/orders/${order.id}/invoice-pdf`, '_blank')}
                className="flex items-center gap-2 px-4 py-2 rounded-xl border border-navy-deep/10 dark:border-white/10 text-xs font-bold uppercase hover:bg-gold-polished hover:text-white transition-all shadow-sm"
              >
                <Printer className="w-4 h-4" />
                Print Invoice
              </button>
              <button
                onClick={handleSendInvoiceEmail}
                disabled={sendingInvoice}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-navy-deep/10 dark:border-white/10 text-xs font-bold uppercase hover:bg-gold-polished hover:text-white transition-all shadow-sm"
              >
                {sendingInvoice ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Email Invoice
              </button>
            </>
          )}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {loading ? (
          <div className="py-32 flex-1 flex items-center justify-center flex-col gap-3">
            <RefreshCw className="w-8 h-8 text-gold-polished animate-spin" />
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Loading order details...</p>
          </div>
        ) : error ? (
          <div className="py-16 text-center text-red-500 font-bold">{error}</div>
        ) : order ? (
          <motion.div
            key="content"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full space-y-8"
          >
            {/* Order Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-navy-deep/5 dark:border-white/5 pb-6">
              <div>
                <div className="flex items-center gap-3 mb-2 flex-wrap">
                  <span className="text-xs font-mono font-bold tracking-wider px-2.5 py-1 rounded-lg bg-navy-deep/5 dark:bg-white/5">
                    #{order.id.toUpperCase()}
                  </span>
                  {getStatusBadge(order.status)}
                  {order.paymentDate && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase bg-blue-500/10 text-blue-500 border border-blue-500/20">
                      <CreditCard className="w-3.5 h-3.5" /> Order Paid
                    </span>
                  )}
                  {order.invoiceIssued && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase bg-purple-500/10 text-purple-500 border border-purple-500/20">
                      <FileText className="w-3.5 h-3.5" /> Invoice Issued
                    </span>
                  )}
                </div>

                {/* Status Stepper Controls (Available once Paid or Processing) */}
                {['Paid', 'Processing', 'Processed', 'Delivered'].includes(order.status) && (
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-xs font-semibold">Change Pipeline Status:</span>
                    <button
                      disabled={updatingStatus}
                      onClick={() => handleStatusChange('order', undefined, 'prev')}
                      className="p-1 rounded bg-navy-deep/10 dark:bg-white/10 hover:bg-gold-polished hover:text-white transition-colors"
                      title="Revert Status"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      disabled={updatingStatus}
                      onClick={() => handleStatusChange('order', undefined, 'next')}
                      className="p-1 rounded bg-navy-deep/10 dark:bg-white/10 hover:bg-gold-polished hover:text-white transition-colors"
                      title="Advance Status"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="text-left md:text-right">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Net Total</p>
                <p className="text-2xl font-black text-navy-deep dark:text-alabaster">
                  {order.currency} {order.netAmount != null ? Number(order.netAmount).toFixed(2) : 'Pending'}
                </p>
              </div>
            </div>

            {/* Main Layout Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Laundry Bags Section */}
              <div className="lg:col-span-8 space-y-6">
                <h2 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-2">
                  <Package className="w-4 h-4 text-gold-polished" /> Laundry Groupings
                </h2>

                <div className="hidden md:flex flex-col gap-6">
                  {order.deliveryGroups.map((group) => (
                    <div key={group.id} className="w-full">
                      {renderDeliveryGroupCard(group, order.currency, handleStatusChange, updatingStatus)}
                    </div>
                  ))}
                </div>

                <div className="block md:hidden">
                  <Swiper modules={[Pagination]} spaceBetween={16} slidesPerView={1} pagination={{ clickable: true }}>
                    {order.deliveryGroups.map((group) => (
                      <SwiperSlide key={group.id}>
                        {renderDeliveryGroupCard(group, order.currency, handleStatusChange, updatingStatus)}
                      </SwiperSlide>
                    ))}
                  </Swiper>
                </div>
              </div>

              {/* Sidebar: Order Info & Payment */}
              <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-28">
                {/* Order Info Panel */}
                <div className="liquid-glass-light dark:liquid-glass-dark border border-navy-deep/10 dark:border-white/10 rounded-3xl p-6 shadow-xl space-y-4">
                  <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">Order Information</h3>

                  <div className="space-y-3 text-xs">
                    {order.customerName && (
                      <div className="flex justify-between items-center py-2 border-b border-navy-deep/5">
                        <span className="font-semibold opacity-70">Customer Name</span>
                        <span className="font-bold">{order.customerName}</span>
                      </div>
                    )}
                    
                    {/* Facility Workplace Address Display */}
                    <div className="flex flex-col py-2 border-b border-navy-deep/5 gap-1">
                      <span className="font-semibold opacity-70 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-gold-polished" /> Processing Facility
                      </span>
                      <span className="font-semibold text-navy-deep dark:text-alabaster pl-5">
                        {order.companyAddress || "Company Headquarters (Default)"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center py-2 border-b border-navy-deep/5">
                      <span className="font-semibold opacity-70 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" /> Order Date
                      </span>
                      <span className="font-medium">
                        {new Date(order.createdAt).toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric',
                        })}
                      </span>
                    </div>

                    {order.phoneNumber && (
                      <div className="flex justify-between items-center py-2 border-b border-navy-deep/5">
                        <span className="font-semibold opacity-70 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5" /> Phone
                        </span>
                        <span className="font-mono">{order.phoneNumber}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="liquid-glass-light dark:liquid-glass-dark border border-navy-deep/10 dark:border-white/10 rounded-3xl p-6 shadow-xl space-y-4">
                  <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5" /> Payment Summary
                  </h3>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between items-center opacity-80">
                      <span>Service Total</span>
                      <span className="font-semibold">{order.currency} {formatPrice(order.totalServiceAmount, true)}</span>
                    </div>
                    <div className="flex justify-between items-center opacity-80">
                      <span>Pickup Delivery Fee</span>
                      <span className="font-semibold">{order.currency} {formatPrice(order.totalPickDeliveryFee, false)}</span>
                    </div>
                    <div className="flex justify-between items-center opacity-80">
                      <span>Return Delivery Fee</span>
                      <span className="font-semibold">{order.currency} {formatPrice(order.totalReturnDeliveryFee, false)}</span>
                    </div>

                    {order.discountAmount != null && order.discountAmount > 0 && (
                      <div className="flex justify-between items-center text-green-500 font-medium bg-green-500/5 px-2.5 py-1.5 rounded-lg border border-green-500/10">
                        <span className="flex items-center gap-1"><Tag className="w-3 h-3" /> Discount</span>
                        <span>-{order.currency} {Number(order.discountAmount).toFixed(2)}</span>
                      </div>
                    )}

                    <div className="h-px bg-navy-deep/10 dark:border-white/10 my-3" />

                    <div className="flex justify-between items-baseline pt-1">
                      <span className="text-sm font-bold uppercase">Net Amount</span>
                      <span className="text-xl font-black text-gold-polished dark:text-gold-metallic">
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

      {/* Edit Modal */}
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
    <div className="liquid-glass-light dark:liquid-glass-dark border border-navy-deep/10 dark:border-white/10 rounded-3xl p-5 sm:p-6 shadow-lg space-y-4 select-none">
      <div className="flex justify-between items-center border-b border-navy-deep/5 pb-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest bg-gold-polished/10 text-gold-polished px-2 py-0.5 rounded">
            {group.deliveryMode} Delivery
          </span>
          <h4 className="text-sm font-bold mt-1">{group.processingRuleName}</h4>
        </div>
        <div className="text-right">
          <span className="text-xs font-mono text-slate-400 block mb-1">Bag #{group.id}</span>
          {group.status && (
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-bold uppercase">{group.status}</span>
              <button
                disabled={disabled}
                onClick={() => onStatusChange('deliveryGroup', group.id, 'prev')}
                className="p-1 rounded bg-navy-deep/10 hover:bg-gold-polished hover:text-white"
              >
                <ChevronLeft className="w-3 h-3" />
              </button>
              <button
                disabled={disabled}
                onClick={() => onStatusChange('deliveryGroup', group.id, 'next')}
                className="p-1 rounded bg-navy-deep/10 hover:bg-gold-polished hover:text-white"
              >
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-2">
        {group.subOrders.map((so) => (
          <div key={so.id} className="flex justify-between items-center text-xs">
            <span className="font-medium">{so.name} x {so.quantity}</span>
            <div className="flex items-center gap-2">
              {so.status && <span className="text-[10px] text-slate-400 font-mono">[{so.status}]</span>}
              <span className="font-mono">{so.finalPrice != null ? `${currency} ${Number(so.finalPrice).toFixed(2)}` : 'Pending'}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 pt-3 border-t text-xs text-slate-400">
        <div>
          <p className="text-[10px] font-bold uppercase">Pickup</p>
          <p className="text-navy-deep dark:text-alabaster font-medium truncate">{group.pickLocation || "Store Drop-off"}</p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase">Return</p>
          <p className="text-navy-deep dark:text-alabaster font-medium truncate">{group.returnLocation || "Store Pickup"}</p>
        </div>
      </div>
    </div>
  );
}