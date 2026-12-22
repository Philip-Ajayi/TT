// components/customer/cart.tsx
'use client';

import React, { useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  ShoppingBag,
  Trash2,
  Copy,
  ArrowRight,
  AlertCircle,
  ChevronDown,
  CheckSquare,
  Square,
  Trash,
  Check,
  Truck,
  Building2,
  Clock,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { useCart, CartItem, DeliveryMode } from '@/context/cart-context';
import Link from 'next/link';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

interface SubmittedGroup {
  groupId: string;
  deliveryMode: string;
  processingRuleName: string;
  pickdeliverycode: string | null;
  items: { name: string; quantity: number }[];
}

export default function CartDrawer({ isOpen, onClose }: CartDrawerProps) {
  const pathname = usePathname();
  const prevPathnameRef = useRef(pathname);

  const {
    items,
    currency,
    discountCode,
    totals,
    stack,
    errors,
    isValid,
    removeItem,
    updateItem,
    duplicateItem,
    setDiscountCode,
    setPhone,
    phone,
    clearCart,
    fetchStack,
    stackLoading,
  } = useCart();

  useEffect(() => {
    if (isOpen && !stack && !stackLoading) {
      fetchStack();
    }
  }, [isOpen, stack, stackLoading, fetchStack]);

  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      if (isOpen) {
        onClose();
      }
    }
  }, [pathname, isOpen, onClose]);

  const [discountInput, setDiscountInput] = useState(discountCode || '');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [showDeliveryBreakdown, setShowDeliveryBreakdown] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Modal State storing created groups, items & pickup codes
  const [submittedModal, setSubmittedModal] = useState<{
    open: boolean;
    hasPickup: boolean;
    orderId?: string;
    deliveryGroups?: SubmittedGroup[];
  }>({ open: false, hasPickup: false });

  // Bulk options states
  const [bulkProcessing, setBulkProcessing] = useState('');
  const [bulkDelivery, setBulkDelivery] = useState<DeliveryMode | ''>('');
  const [bulkPickAddr, setBulkPickAddr] = useState('');
  const [bulkReturnAddr, setBulkReturnAddr] = useState('');

  const allSelected = items.length > 0 && selectedItemIds.length === items.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedItemIds([]);
    } else {
      setSelectedItemIds(items.map((i) => i.id));
    }
  };

  const toggleSelectItem = (id: string) => {
    setSelectedItemIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleApplyBulk = () => {
    if (selectedItemIds.length === 0) return;
    selectedItemIds.forEach((id) => {
      const updates: any = {};
      if (bulkProcessing) updates.processingRuleId = bulkProcessing;
      if (bulkDelivery) {
        updates.deliveryMode = bulkDelivery as DeliveryMode;
        if (bulkDelivery === 'none') {
          updates.pickAddressId = undefined;
          updates.returnAddressId = undefined;
        } else if (bulkDelivery === 'pick') {
          updates.returnAddressId = undefined;
        } else if (bulkDelivery === 'return') {
          updates.pickAddressId = undefined;
        }
      }
      if (bulkPickAddr && (bulkDelivery === 'pick' || bulkDelivery === 'both')) {
        updates.pickAddressId = bulkPickAddr;
      }
      if (bulkReturnAddr && (bulkDelivery === 'return' || bulkDelivery === 'both')) {
        updates.returnAddressId = bulkReturnAddr;
      }
      updateItem(id, updates);
    });
  };

  const getFormattedName = (item: CartItem) => item.name;

  const formatPrice = (amount: number | null | undefined) => {
    if (amount === null || amount === undefined) return 'Price computed later';
    return `${currency?.code || 'NGN'} ${amount.toFixed(2)}`;
  };

  const handleCheckout = async () => {
    try {
      setIsSubmitting(true);
      setSubmitError(null);

      if (!phone || !currency) {
        throw new Error('Missing phone or currency');
      }

      const hasPickup = items.some(
        (item) => item.deliveryMode === 'pick' || item.deliveryMode === 'both'
      );

      const payload = {
        phoneNumber: phone,
        currencyId: currency.id,
        discountRuleCode: discountCode || undefined,
        cartItems: items.map((item) => {
          const base = {
            processingRuleId: item.processingRuleId,
            quantity: item.quantity,
            deliveryMode: item.deliveryMode,
            pickAddressId: item.pickAddressId,
            returnAddressId: item.returnAddressId,
            name: item.name,
          };
          switch (item.type) {
            case 'cloth':
              return { ...base, type: item.type, clothId: item.clothId };
            case 'variant':
              return { ...base, type: item.type, variantId: item.variantId };
            case 'clothPartialService':
              return { ...base, type: item.type, clothPartialServiceId: item.clothPartialServiceId };
            case 'variantPartialService':
              return { ...base, type: item.type, variantPartialServiceId: item.variantPartialServiceId };
            default:
              throw new Error(`Unknown item type: ${item.type}`);
          }
        }),
      };

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const resData = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(resData.message || 'Could not place order. Please try again.');
      }

      clearCart();
      setSelectedItemIds([]);
      setDiscountInput('');
      onClose();

      setSubmittedModal({
        open: true,
        hasPickup,
        orderId: resData.orderId,
        deliveryGroups: resData.deliveryGroups || [],
      });
    } catch (err: any) {
      setSubmitError(err.message || 'Something went wrong. Give it another try.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      {/* ── CART DRAWER ── */}
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
              className="fixed inset-0 z-[60] bg-navy-deep/40 backdrop-blur-sm"
            />

            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 right-0 z-[70] h-[100dvh] w-full sm:max-w-lg lg:max-w-xl bg-white dark:bg-canvas-dark border-l border-navy-deep/10 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden text-slate-blue dark:text-platinum"
            >
              {/* Header */}
              <div className="p-4 sm:p-5 border-b border-navy-deep/10 dark:border-white/10 flex items-center justify-between gap-2 bg-white/50 dark:bg-canvas-dark/50 backdrop-blur-md shrink-0">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <ShoppingBag className="w-5 h-5 text-gold-polished dark:text-gold-metallic shrink-0" />
                  <h2 className="text-base sm:text-lg lg:text-xl font-black uppercase tracking-wider text-navy-deep dark:text-white truncate">
                    Your Laundry Cart
                  </h2>
                  <span className="text-[11px] sm:text-xs px-2 sm:px-2.5 py-0.5 sm:py-1 bg-gold-metallic/10 text-gold-polished font-bold rounded-full shrink-0 whitespace-nowrap">
                    {items.length} {items.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                  {items.length > 0 && (
                    <button
                      onClick={clearCart}
                      className="p-2 rounded-xl hover:bg-red-500/10 text-red-500 transition-all"
                      title="Empty cart"
                      aria-label="Empty cart"
                    >
                      <Trash className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                  )}
                  <button
                    onClick={onClose}
                    aria-label="Close cart"
                    className="p-2 rounded-xl hover:bg-navy-deep/5 dark:hover:bg-white/5 transition-all"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {items.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center">
                  <ShoppingBag className="w-16 h-16 text-slate-300 dark:text-white/10 stroke-[1] mb-4" />
                  <p className="text-sm font-medium opacity-60">
                    Your cart is empty. Add some clothes to get started.
                  </p>
                  <button
                    onClick={onClose}
                    className="mt-4 text-xs font-bold uppercase tracking-wider text-gold-polished hover:underline"
                  >
                    Continue shopping
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-5 space-y-4 sm:space-y-5">
                    {/* Bulk Actions */}
                    <div className="p-3.5 sm:p-4 rounded-2xl border border-navy-deep/5 dark:border-white/5 bg-navy-deep/[2%] dark:bg-white/[2%] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          onClick={toggleSelectAll}
                          className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-navy-deep dark:text-alabaster"
                        >
                          {allSelected ? (
                            <CheckSquare className="w-4 h-4 text-gold-polished shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 shrink-0" />
                          )}
                          Select all
                        </button>
                        <span className="text-[11px] font-semibold text-slate-400">
                          {selectedItemIds.length} selected
                        </span>
                      </div>

                      {selectedItemIds.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-navy-deep/5 dark:border-white/5">
                          <select
                            value={bulkProcessing}
                            onChange={(e) => setBulkProcessing(e.target.value)}
                            className="w-full p-2.5 sm:p-2 text-sm sm:text-xs rounded-xl bg-white dark:bg-canvas-dark border border-navy-deep/10 dark:border-white/10"
                          >
                            <option value="">Cleaning service</option>
                            {stack?.processingRules.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                          <select
                            value={bulkDelivery}
                            onChange={(e) => setBulkDelivery(e.target.value as DeliveryMode)}
                            className="w-full p-2.5 sm:p-2 text-sm sm:text-xs rounded-xl bg-white dark:bg-canvas-dark border border-navy-deep/10 dark:border-white/10"
                          >
                            <option value="">Delivery</option>
                            <option value="none">Self (I drop off &amp; pick up)</option>
                            <option value="pick">Pick up from me</option>
                            <option value="return">Deliver back to me</option>
                            <option value="both">Pick up and deliver back</option>
                          </select>
                          {(bulkDelivery === 'pick' || bulkDelivery === 'both') && (
                            <select
                              value={bulkPickAddr}
                              onChange={(e) => setBulkPickAddr(e.target.value)}
                              className="sm:col-span-2 w-full p-2.5 sm:p-2 text-sm sm:text-xs rounded-xl bg-white dark:bg-canvas-dark border border-navy-deep/10 dark:border-white/10"
                            >
                              <option value="">Pickup address</option>
                              {stack?.customerAddresses.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.label}
                                </option>
                              ))}
                            </select>
                          )}
                          {(bulkDelivery === 'return' || bulkDelivery === 'both') && (
                            <select
                              value={bulkReturnAddr}
                              onChange={(e) => setBulkReturnAddr(e.target.value)}
                              className="sm:col-span-2 w-full p-2.5 sm:p-2 text-sm sm:text-xs rounded-xl bg-white dark:bg-canvas-dark border border-navy-deep/10 dark:border-white/10"
                            >
                              <option value="">Delivery address</option>
                              {stack?.customerAddresses.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.label}
                                </option>
                              ))}
                            </select>
                          )}
                          <button
                            onClick={handleApplyBulk}
                            className="sm:col-span-2 py-2.5 sm:py-2 text-xs font-bold uppercase bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark rounded-xl tracking-wider"
                          >
                            Update selected
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Cart Items */}
                    {items.map((item) => {
                      const hasPickError =
                        (item.deliveryMode === 'pick' || item.deliveryMode === 'both') &&
                        !item.pickAddressId;
                      const hasReturnError =
                        (item.deliveryMode === 'return' || item.deliveryMode === 'both') &&
                        !item.returnAddressId;
                      const hasRuleError = !item.processingRuleId;
                      const hasDeliveryError = !item.deliveryMode;
                      const needsAddress =
                        item.deliveryMode === 'pick' ||
                        item.deliveryMode === 'return' ||
                        item.deliveryMode === 'both';

                      return (
                        <div
                          key={item.id}
                          className="p-3.5 sm:p-4 rounded-2xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-canvas-dark/50 space-y-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                              <button
                                onClick={() => toggleSelectItem(item.id)}
                                className="mt-0.5 shrink-0"
                                aria-label={`Select ${item.name}`}
                              >
                                {selectedItemIds.includes(item.id) ? (
                                  <CheckSquare className="w-4 h-4 text-gold-polished" />
                                ) : (
                                  <Square className="w-4 h-4" />
                                )}
                              </button>
                              <div className="min-w-0">
                                <h4 className="text-sm font-bold text-navy-deep dark:text-white leading-tight break-words">
                                  {getFormattedName(item)}
                                </h4>
                                <p className="text-xs text-gold-polished font-black mt-1">
                                  {formatPrice(item.finalPrice)}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => duplicateItem(item.id)}
                                className="p-2 sm:p-1.5 rounded-lg hover:bg-navy-deep/5 dark:hover:bg-white/5"
                                title="Duplicate"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => removeItem(item.id)}
                                className="p-2 sm:p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                                title="Remove"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            <div className="min-w-0">
                              <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">
                                Cleaning method
                              </label>
                              <select
                                value={item.processingRuleId}
                                onChange={(e) =>
                                  updateItem(item.id, { processingRuleId: e.target.value })
                                }
                                className={`w-full p-2.5 sm:p-2 text-sm sm:text-xs rounded-xl bg-white dark:bg-canvas-dark border ${
                                  hasRuleError ? 'border-red-500' : 'border-navy-deep/10 dark:border-white/10'
                                }`}
                              >
                                <option value="">Choose one</option>
                                {stack?.processingRules.map((r) => (
                                  <option key={r.id} value={r.id}>
                                    {r.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="min-w-0">
                              <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">
                                Delivery option
                              </label>
                              <select
                                value={item.deliveryMode || ''}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  const updates: any = {
                                    deliveryMode: value ? (value as DeliveryMode) : null,
                                  };
                                  if (value === 'none') {
                                    updates.pickAddressId = undefined;
                                    updates.returnAddressId = undefined;
                                  } else if (value === 'pick') {
                                    updates.returnAddressId = undefined;
                                  } else if (value === 'return') {
                                    updates.pickAddressId = undefined;
                                  }
                                  updateItem(item.id, updates);
                                }}
                                className={`w-full p-2.5 sm:p-2 text-sm sm:text-xs rounded-xl bg-white dark:bg-canvas-dark border ${
                                  hasDeliveryError ? 'border-red-500' : 'border-navy-deep/10 dark:border-white/10'
                                }`}
                              >
                                <option value="">Choose one</option>
                                <option value="none">Self (I drop off &amp; pick up)</option>
                                <option value="pick">Pick up from me</option>
                                <option value="return">Deliver back to me</option>
                                <option value="both">Pick up and deliver back</option>
                              </select>
                            </div>

                            {(item.deliveryMode === 'pick' || item.deliveryMode === 'both') && (
                              <div className="sm:col-span-2 min-w-0">
                                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">
                                  Pickup address
                                </label>
                                <select
                                  value={item.pickAddressId || ''}
                                  onChange={(e) =>
                                    updateItem(item.id, { pickAddressId: e.target.value })
                                  }
                                  className={`w-full p-2.5 sm:p-2 text-sm sm:text-xs rounded-xl bg-white dark:bg-canvas-dark border ${
                                    hasPickError ? 'border-red-500' : 'border-navy-deep/10 dark:border-white/10'
                                  }`}
                                >
                                  <option value="">Select your pickup address</option>
                                  {stack?.customerAddresses.map((a) => (
                                    <option key={a.id} value={a.id}>
                                      {a.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            {(item.deliveryMode === 'return' || item.deliveryMode === 'both') && (
                              <div className="sm:col-span-2 min-w-0">
                                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">
                                  Delivery address
                                </label>
                                <select
                                  value={item.returnAddressId || ''}
                                  onChange={(e) =>
                                    updateItem(item.id, { returnAddressId: e.target.value })
                                  }
                                  className={`w-full p-2.5 sm:p-2 text-sm sm:text-xs rounded-xl bg-white dark:bg-canvas-dark border ${
                                    hasReturnError ? 'border-red-500' : 'border-navy-deep/10 dark:border-white/10'
                                  }`}
                                >
                                  <option value="">Select your delivery address</option>
                                  {stack?.customerAddresses.map((a) => (
                                    <option key={a.id} value={a.id}>
                                      {a.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>

                          {(hasPickError || hasReturnError) ? (
                            <div className="p-2.5 text-[11px] bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 rounded-xl flex items-start sm:items-center gap-2">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 sm:mt-0" />
                              <span>
                                Missing address? Add one in your{' '}
                                <Link
                                  href="/profile"
                                  onClick={onClose}
                                  className="underline font-bold hover:text-gold-polished"
                                >
                                  Profile
                                </Link>
                                .
                              </span>
                            </div>
                          ) : needsAddress ? (
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                              <MapPin className="w-3 h-3 shrink-0 text-gold-polished" />
                              <span>
                                Address not listed?{' '}
                                <Link
                                  href="/profile"
                                  onClick={onClose}
                                  className="underline font-semibold text-gold-polished hover:opacity-80"
                                >
                                  Add new address in Profile
                                </Link>
                              </span>
                            </div>
                          ) : null}

                          <div className="flex items-center justify-between border-t border-navy-deep/5 dark:border-white/5 pt-3">
                            <span className="text-xs font-semibold text-slate-400">Quantity</span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() =>
                                  updateItem(item.id, { quantity: Math.max(1, item.quantity - 1) })
                                }
                                aria-label="Decrease quantity"
                                className="w-8 h-8 sm:w-7 sm:h-7 flex items-center justify-center rounded-lg bg-navy-deep/5 dark:bg-white/5 font-black text-sm"
                              >
                                -
                              </button>
                              <span className="text-xs font-bold px-2 min-w-[24px] text-center">
                                {item.quantity}
                              </span>
                              <button
                                onClick={() =>
                                  updateItem(item.id, { quantity: item.quantity + 1 })
                                }
                                aria-label="Increase quantity"
                                className="w-8 h-8 sm:w-7 sm:h-7 flex items-center justify-center rounded-lg bg-navy-deep/5 dark:bg-white/5 font-black text-sm"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Checkout Footer */}
                  <div className="p-4 sm:p-5 border-t border-navy-deep/10 dark:border-white/10 bg-white dark:bg-canvas-dark space-y-3 sm:space-y-3.5 shrink-0 max-h-[52dvh] overflow-y-auto">
                    <div>
                      <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">
                        Phone number <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="tel"
                        value={phone || ''}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="e.g. +2348000000000"
                        className={`w-full px-3.5 py-2.5 rounded-xl border ${
                          errors.phone ? 'border-red-500' : 'border-navy-deep/10 dark:border-white/10'
                        } bg-white/40 dark:bg-navy-deep/40 text-sm sm:text-xs focus:outline-none focus:border-gold-polished`}
                      />
                      {errors.phone && (
                        <p className="text-[11px] text-red-500 mt-1">{errors.phone}</p>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={discountInput}
                        onChange={(e) => setDiscountInput(e.target.value)}
                        placeholder="Got a promo code?"
                        className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 text-sm sm:text-xs focus:outline-none focus:border-gold-polished"
                      />
                      <button
                        onClick={() => setDiscountCode(discountInput.trim() || null)}
                        className="px-4 py-2.5 bg-navy-deep dark:bg-white/10 text-white text-xs font-bold rounded-xl tracking-wider uppercase shrink-0"
                      >
                        Apply
                      </button>
                    </div>

                    <div className="space-y-1.5 text-xs font-semibold">
                      <div className="flex justify-between gap-2">
                        <span>Cleaning total</span>
                        <span className="shrink-0">{formatPrice(totals?.totalserviceamount)}</span>
                      </div>

                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => setShowDeliveryBreakdown(!showDeliveryBreakdown)}
                          className="w-full flex items-center justify-between gap-2 hover:text-gold-polished transition-colors"
                        >
                          <span className="flex items-center gap-1">
                            Delivery fee{' '}
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform ${
                                showDeliveryBreakdown ? 'rotate-180' : ''
                              }`}
                            />
                          </span>
                          <span className="shrink-0">{formatPrice(totals?.totalDeliveryFee)}</span>
                        </button>

                        <AnimatePresence>
                          {showDeliveryBreakdown && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 0.7 }}
                              exit={{ height: 0, opacity: 0 }}
                              className="pl-4 space-y-1 text-[11px] overflow-hidden"
                            >
                              <div className="flex justify-between gap-2">
                                <span>• Pickup fee</span>
                                <span>{formatPrice(totals?.totalpickdeliveryfee)}</span>
                              </div>
                              <div className="flex justify-between gap-2">
                                <span>• Return delivery fee</span>
                                <span>{formatPrice(totals?.totalreturndeliveryfee)}</span>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                      {totals && totals.discountAmount > 0 && (
                        <div className="flex justify-between gap-2 text-green-500">
                          <span>Promo discount</span>
                          <span className="shrink-0">-{formatPrice(totals.discountAmount)}</span>
                        </div>
                      )}

                      <div className="pt-2 border-t border-navy-deep/10 dark:border-white/10 flex flex-wrap justify-between items-baseline gap-2 text-sm font-black text-navy-deep dark:text-white">
                        <span>Total</span>
                        <div className="text-right">
                          {totals && totals.discountAmount > 0 && totals.netamount !== null && (
                            <span className="block text-[11px] text-slate-400 line-through font-medium">
                              {formatPrice(
                                (totals.totalserviceamount || 0) +
                                  totals.totalDeliveryFee +
                                  totals.discountAmount
                              )}
                            </span>
                          )}
                          <span className="text-gold-polished dark:text-gold-metallic">
                            {formatPrice(totals?.netamount)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {submitError && (
                      <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span className="break-words">{submitError}</span>
                      </div>
                    )}

                    <button
                      onClick={handleCheckout}
                      disabled={!isValid || isSubmitting}
                      className="w-full py-3.5 sm:py-4 rounded-xl bg-gradient-to-r from-gold-polished via-gold-metallic to-gold-pastel text-white dark:text-canvas-dark text-sm font-black uppercase tracking-widest shadow-xl hover:opacity-90 disabled:opacity-40 transition-all flex items-center justify-center gap-2"
                    >
                      {isSubmitting ? 'Placing your order...' : 'Place order'}
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ── ANIMATED ORDER SUBMITTED CONFIRMATION MODAL ── */}
      <AnimatePresence>
        {submittedModal.open && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSubmittedModal((p) => ({ ...p, open: false }))}
              className="absolute inset-0 bg-navy-deep/70 backdrop-blur-md"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 16 }}
              transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              className="relative z-10 w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-3xl border border-gold-polished/30 bg-white dark:bg-canvas-dark p-5 sm:p-7 shadow-2xl text-center space-y-4"
            >
              <button
                type="button"
                onClick={() => setSubmittedModal((p) => ({ ...p, open: false }))}
                aria-label="Close confirmation"
                className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:bg-navy-deep/5 dark:hover:bg-white/5"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Animated Badge */}
              <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
                <motion.span
                  initial={{ scale: 0.7, opacity: 0.8 }}
                  animate={{ scale: [0.9, 1.38, 0.9], opacity: [0.6, 0, 0.6] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute inset-0 rounded-full bg-emerald-500/20"
                />
                <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-lg shadow-emerald-500/30">
                  <Check className="w-8 h-8 stroke-[3]" />
                </div>
              </div>

              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  <Clock className="w-3 h-3 animate-pulse shrink-0" />
                  Awaiting Staff Confirmation
                </span>

                <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight">
                  Order{' '}
                  <span className="bg-gradient-to-r from-gold-polished via-gold-metallic to-gold-pastel bg-clip-text text-transparent">
                    Submitted!
                  </span>
                </h2>
                {submittedModal.orderId && (
                  <p className="text-xs font-mono font-bold text-slate-400">
                    Order ID: #{submittedModal.orderId}
                  </p>
                )}
              </div>

              {/* Delivery Groups with Pick Codes & Sub-order Items */}
              {submittedModal.deliveryGroups && submittedModal.deliveryGroups.length > 0 && (
                <div className="space-y-3 text-left max-h-64 overflow-y-auto pr-1">
                  {submittedModal.deliveryGroups.map((group) => {
                    const hasPickCode = !!group.pickdeliverycode;
                    return (
                      <div
                        key={group.groupId}
                        className="p-3.5 rounded-2xl border border-navy-deep/10 dark:border-white/10 bg-navy-deep/[2%] dark:bg-white/[2%] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-navy-deep/5 dark:border-white/5 pb-2">
                          <span className="text-xs font-black uppercase text-navy-deep dark:text-alabaster">
                            {group.processingRuleName} ({group.deliveryMode})
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {group.groupId}
                          </span>
                        </div>

                        {/* Pickup Code Display */}
                        {hasPickCode && (
                          <div className="p-2.5 rounded-xl bg-gold-polished/10 border border-gold-polished/30 flex items-center justify-between gap-2">
                            <div>
                              <span className="text-[10px] font-black uppercase tracking-widest text-gold-polished flex items-center gap-1">
                                <ShieldCheck className="w-3 h-3" /> Pickup Security Code
                              </span>
                              <span className="text-base font-mono font-black text-navy-deep dark:text-white tracking-widest">
                                {group.pickdeliverycode}
                              </span>
                            </div>
                            <span className="text-[10px] font-semibold text-slate-500 max-w-[130px] text-right">
                              Give to rider upon pickup
                            </span>
                          </div>
                        )}

                        {/* List items under this group */}
                        <div className="space-y-1">
                          <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                            Items in Bag:
                          </span>
                          <ul className="text-xs space-y-1">
                            {group.items.map((it, idx) => (
                              <li key={idx} className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                                <span>{it.name}</span>
                                <span className="font-bold text-slate-400">×{it.quantity}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Informational Message */}
              <div className="p-3 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-navy-deep/[2%] dark:bg-white/[2%] text-left flex items-start gap-2.5">
                <div className="p-2 rounded-lg bg-gold-polished/15 text-gold-polished shrink-0 mt-0.5">
                  {submittedModal.hasPickup ? <Truck className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
                </div>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {submittedModal.hasPickup ? (
                    <>Staff will verify your laundry before confirming payment. Keep your pickup code ready for our rider.</>
                  ) : (
                    <>Bring your items to our facility for staff confirmation. Payment happens seamlessly afterwards.</>
                  )}
                </p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSubmittedModal((p) => ({ ...p, open: false }))}
                  className="w-full sm:flex-1 py-2.5 px-3 rounded-xl border border-navy-deep/10 dark:border-white/10 text-xs font-bold uppercase tracking-wider hover:bg-navy-deep/5 transition-colors"
                >
                  Continue Browsing
                </button>
                <Link
                  href="/orders"
                  onClick={() => setSubmittedModal((p) => ({ ...p, open: false }))}
                  className="w-full sm:flex-1 py-2.5 px-3 rounded-xl bg-gold-polished text-white text-xs font-bold uppercase tracking-wider shadow-lg hover:opacity-90 inline-flex items-center justify-center gap-1.5"
                >
                  View Orders <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}