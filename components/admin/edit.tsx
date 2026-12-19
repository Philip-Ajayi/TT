// components/admin/edit.tsx
'use client';

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus, Trash2, ChevronRight, AlertCircle } from 'lucide-react';
import { calculateMilesDistance } from '@/lib/utils/geo';
import { determineSubOrderPrice, determineDeliveryFee, applyDiscountRule } from '@/lib/utils/order-helpers';

// ── TYPES ──────────────────────────────────────────────────────
interface ClothListItem {
  id: string;
  name: string;
  price?: number;
  isspecial?: boolean;
  disabled?: boolean;
  variants?: VariantItem[];
  clothPartialServices?: PartialServiceItem[];
}

interface VariantItem {
  id: string;
  name: string;
  price?: number;
  isspecial?: boolean;
  disabled?: boolean;
  variantPartialServices?: PartialServiceItem[];
}

interface PartialServiceItem {
  id: string;
  name: string;
  price?: number;
  isspecial?: boolean;
}

interface CustomerAddress {
  id: string;
  label: string;
  address?: string;
  longitude: number;
  latitude: number;
  isDefault: boolean;
}

interface ProcessingRule {
  id: string;
  name: string;
  multiplier: number;
}

interface DiscountRule {
  id: string;
  code: string;
  type: string;
  percentage: number;
  capNaira: number | null;
}

interface Currency {
  id: string;
  code: string;
  multiplier: number;
}

interface DeliverySetup1 { miles: string; pricePerMile: number; }
interface DeliverySetup2 { quantity: string; multiplier: number; }

interface SubOrderEdit {
  id?: string;
  clothId?: string | null;
  variantId?: string | null;
  clothPartialServiceId?: string | null;
  variantPartialServiceId?: string | null;
  name: string;
  quantity: number;
  finalPrice: number | null;
  priceFromProduct?: number | null;
  isSpecial?: boolean;
}

interface DeliveryGroupEdit {
  id?: string;
  processingRuleId: string;
  processingRuleName?: string;
  deliveryMode: string;
  pickAddressId: string | null;
  returnAddressId: string | null;
  subOrders: SubOrderEdit[];
  pickdeliveryfee: number;
  returndeliveryfee: number;
}

interface OrderEditState {
  status: string;
  currencyCode: string;
  discountRuleCode: string | null;
  discountAmount: number;
  discountRuleId?: string | null;
  deliveryGroups: DeliveryGroupEdit[];
  totalserviceamount: number;
  totalpickdeliveryfee: number;
  totalreturndeliveryfee: number;
  totalamount: number;
  netamount: number;
}

interface EditModalProps {
  orderId: string;
  onClose: () => void;
  onUpdate: () => void;
}

export default function OrderEditModal({ orderId, onClose, onUpdate }: EditModalProps) {
  const [clothList, setClothList] = useState<ClothListItem[]>([]);
  const [processingRules, setProcessingRules] = useState<ProcessingRule[]>([]);
  const [discountRules, setDiscountRules] = useState<DiscountRule[]>([]);
  const [currencies, setCurrencies] = useState<Currency[]>([]);
  const [customerAddresses, setCustomerAddresses] = useState<CustomerAddress[]>([]);
  const [companyAddress, setCompanyAddress] = useState<{
    address: string;
    longitude: number;
    latitude: number;
  } | null>(null);
  const [deliverySetup1, setDeliverySetup1] = useState<DeliverySetup1[]>([]);
  const [deliverySetup2, setDeliverySetup2] = useState<DeliverySetup2[]>([]);

  const [order, setOrder] = useState<OrderEditState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [discountMode, setDiscountMode] = useState<'code' | 'amount'>('code');

  // Cascading Menu State
  const [addMenuGroupIdx, setAddMenuGroupIdx] = useState<number | null>(null);
  const [menuStage, setMenuStage] = useState(1);
  const [selectedCloth, setSelectedCloth] = useState<ClothListItem | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<VariantItem | null>(null);
  const [selectedPartialService, setSelectedPartialService] = useState<PartialServiceItem | null>(null);

  const groupsEndRef = useRef<HTMLDivElement>(null);

  const getProductPricing = useCallback(
    (
      clothId?: string | null,
      variantId?: string | null,
      clothPSId?: string | null,
      variantPSId?: string | null
    ): { basePrice: number | null; isSpecial: boolean } => {
      if (!clothId) return { basePrice: null, isSpecial: false };
      const cloth = clothList.find(c => c.id === clothId);
      if (!cloth) return { basePrice: null, isSpecial: false };

      if (variantId) {
        const variant = cloth.variants?.find(v => v.id === variantId);
        if (variantPSId) {
          const ps = variant?.variantPartialServices?.find(p => p.id === variantPSId);
          return { basePrice: ps?.price ?? null, isSpecial: ps?.isspecial ?? false };
        }
        return { basePrice: variant?.price ?? null, isSpecial: variant?.isspecial ?? false };
      }

      if (clothPSId) {
        const ps = cloth.clothPartialServices?.find(p => p.id === clothPSId);
        return { basePrice: ps?.price ?? null, isSpecial: ps?.isspecial ?? false };
      }

      return { basePrice: cloth.price ?? null, isSpecial: cloth.isspecial ?? false };
    },
    [clothList]
  );

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [stackRes, clothRes] = await Promise.all([
        fetch(`/api/stack/order-edit/${orderId}`),
        fetch('/api/stack/edit-cloth'),
      ]);

      if (!stackRes.ok) throw new Error('Failed to load order data');
      if (!clothRes.ok) throw new Error('Failed to load cloths');

      const stackData = await stackRes.json();
      const clothData: ClothListItem[] = await clothRes.json();

      setClothList(clothData);
      setProcessingRules(stackData.processingRules);
      setDiscountRules(stackData.discountRules);
      setCurrencies(stackData.currencies);
      const companyAddrs: { address: string; longitude: number; latitude: number }[] =
        stackData.companyAddresses || [];
      const custAddrs: CustomerAddress[] = stackData.customerAddresses || [];
      const defaultCust = custAddrs.find((a) => a.isDefault);

      let resolvedCompanyAddr = companyAddrs[0] || null;
      if (companyAddrs.length > 1 && defaultCust) {
        let minDist = Infinity;
        for (const comp of companyAddrs) {
          const dist = calculateMilesDistance(
            defaultCust.latitude,
            defaultCust.longitude,
            comp.latitude,
            comp.longitude
          );
          if (dist >= 0 && dist < minDist) {
            minDist = dist;
            resolvedCompanyAddr = comp;
          }
        }
      }

      setCustomerAddresses(custAddrs);
      setCompanyAddress(resolvedCompanyAddr);
      setDeliverySetup1(stackData.deliverySetup1);
      setDeliverySetup2(stackData.deliverySetup2);

      const orderData = stackData.order;
      const groups: DeliveryGroupEdit[] = orderData.deliveryGroups.map((dg: any) => ({
        id: dg.id,
        processingRuleId: dg.processingRuleId,
        processingRuleName: dg.processingRuleName,
        deliveryMode: dg.deliveryMode || 'none',
        pickAddressId: dg.pickAddressId || null,
        returnAddressId: dg.returnAddressId || null,
        pickdeliveryfee: dg.pickdeliveryfee,
        returndeliveryfee: dg.returndeliveryfee,
        subOrders: dg.subOrders.map((so: any) => ({
          id: so.id,
          clothId: so.clothId,
          variantId: so.variantId,
          clothPartialServiceId: so.clothPartialServiceId,
          variantPartialServiceId: so.variantPartialServiceId,
          name: so.name,
          quantity: so.quantity,
          finalPrice: so.finalPrice,
        })),
      }));

      const initialDiscountAmount = orderData.discountAmount || 0;
      const initialDiscountCode = orderData.discountRuleCode || null;

      setOrder({
        status: orderData.status || 'Initiated',
        currencyCode: orderData.currencyCode,
        discountRuleCode: initialDiscountCode,
        discountAmount: initialDiscountAmount,
        discountRuleId: orderData.discountRuleId || null,
        deliveryGroups: groups,
        totalserviceamount: orderData.totalserviceamount,
        totalpickdeliveryfee: orderData.totalpickdeliveryfee,
        totalreturndeliveryfee: orderData.totalreturndeliveryfee,
        totalamount: orderData.totalserviceamount + orderData.totalpickdeliveryfee + orderData.totalreturndeliveryfee,
        netamount: orderData.netamount,
      });

      if (initialDiscountCode) {
        setDiscountMode('code');
      } else {
        setDiscountMode('amount');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const computeDeliveryFeeForGroup = useCallback(
    (mode: string, pickAddrId: string | null, returnAddrId: string | null, quantity: number): { pick: number; return: number } => {
      if (!companyAddress) return { pick: 0, return: 0 };
      let pickFee = 0;
      let returnFee = 0;

      const currMult = currencies.find(c => c.code === order?.currencyCode)?.multiplier || 1;

      if (mode === 'both' || mode === 'pick') {
        if (pickAddrId) {
          const addr = customerAddresses.find(a => a.id === pickAddrId);
          if (addr) {
            const miles = calculateMilesDistance(
              companyAddress.latitude, companyAddress.longitude,
              addr.latitude, addr.longitude
            );
            pickFee = determineDeliveryFee({
              miles,
              totalQuantity: quantity,
              deliverySetups1: deliverySetup1,
              deliverySetups2: deliverySetup2,
              currencyMultiplier: currMult,
            });
          }
        }
      }
      if (mode === 'both' || mode === 'return') {
        if (returnAddrId) {
          const addr = customerAddresses.find(a => a.id === returnAddrId);
          if (addr) {
            const miles = calculateMilesDistance(
              companyAddress.latitude, companyAddress.longitude,
              addr.latitude, addr.longitude
            );
            returnFee = determineDeliveryFee({
              miles,
              totalQuantity: quantity,
              deliverySetups1: deliverySetup1,
              deliverySetups2: deliverySetup2,
              currencyMultiplier: currMult,
            });
          }
        }
      }
      return { pick: pickFee, return: returnFee };
    },
    [companyAddress, customerAddresses, deliverySetup1, deliverySetup2, currencies, order?.currencyCode]
  );

  const recomputeAll = useCallback(
    (groups: DeliveryGroupEdit[]) => {
      const newGroups = groups.map(g => {
        const totalQty = g.subOrders.reduce((sum, so) => sum + so.quantity, 0);
        const { pick, return: ret } = computeDeliveryFeeForGroup(g.deliveryMode, g.pickAddressId, g.returnAddressId, totalQty);
        return { ...g, pickdeliveryfee: pick, returndeliveryfee: ret };
      });

      const totalService = newGroups.reduce(
        (sum, g) => sum + g.subOrders.reduce((s, so) => s + (so.finalPrice ?? 0), 0),
        0
      );
      const totalPick = newGroups.reduce((sum, g) => sum + g.pickdeliveryfee, 0);
      const totalReturn = newGroups.reduce((sum, g) => sum + g.returndeliveryfee, 0);
      const totalAmount = totalService + totalPick + totalReturn;

      return { newGroups, totalService, totalPick, totalReturn, totalAmount };
    },
    [computeDeliveryFeeForGroup]
  );

  const updateOrderState = useCallback(
    (newGroups: DeliveryGroupEdit[], discountInfo?: { mode: 'code' | 'amount'; code?: string; amount?: number }) => {
      if (!order) return;
      const { newGroups: recalcGroups, totalService, totalPick, totalReturn, totalAmount } = recomputeAll(newGroups);

      const activeMode = discountInfo ? discountInfo.mode : discountMode;
      let calculatedDiscountAmount = 0;
      let calculatedRuleId: string | null = null;
      let calculatedRuleCode: string | null = null;

      if (activeMode === 'code') {
        const targetCode = discountInfo && discountInfo.mode === 'code'
          ? (discountInfo.code ?? '')
          : (order.discountRuleCode ?? '');

        if (targetCode) {
          const rule = discountRules.find(r => r.code === targetCode);
          if (rule) {
            const currMult = currencies.find(c => c.code === order.currencyCode)?.multiplier || 1;
            const deduction = applyDiscountRule({
              discountType: rule.type,
              percentage: rule.percentage,
              capInNgn: rule.capNaira,
              currencyMultiplier: currMult,
              currentServicesTotal: totalService,
              currentPickDeliveryTotal: totalPick,
              currentReturnDeliveryTotal: totalReturn,
            });
            calculatedDiscountAmount = deduction.servicesDiscount + deduction.pickDeliveryDiscount + deduction.returnDeliveryDiscount;
            calculatedRuleId = rule.id;
            calculatedRuleCode = rule.code;
          }
        }
      } else {
        const targetAmount = discountInfo && discountInfo.mode === 'amount' && discountInfo.amount !== undefined
          ? discountInfo.amount
          : order.discountAmount;

        calculatedDiscountAmount = Math.min(Math.max(0, targetAmount || 0), totalAmount);
        calculatedRuleId = null;
        calculatedRuleCode = null;
      }

      const netAmount = Math.max(0, totalAmount - calculatedDiscountAmount);

      setOrder(prev =>
        prev
          ? {
              ...prev,
              deliveryGroups: recalcGroups,
              totalserviceamount: totalService,
              totalpickdeliveryfee: totalPick,
              totalreturndeliveryfee: totalReturn,
              totalamount: totalAmount,
              discountAmount: calculatedDiscountAmount,
              discountRuleId: calculatedRuleId,
              discountRuleCode: calculatedRuleCode,
              netamount: netAmount,
            }
          : null
      );
    },
    [order, recomputeAll, discountRules, currencies, discountMode]
  );

  const handleGroupChange = (groupIdx: number, field: keyof DeliveryGroupEdit, value: any) => {
    if (!order) return;

    const newGroups = order.deliveryGroups.map((group, idx) => {
      if (idx !== groupIdx) return group;

      const updatedGroup = { ...group, [field]: value };

      if (field === 'processingRuleId') {
        const rule = processingRules.find(r => r.id === value);
        updatedGroup.processingRuleName = rule?.name || '';

        if (rule) {
          const currMult = currencies.find(c => c.code === order.currencyCode)?.multiplier || 1;
          updatedGroup.subOrders = updatedGroup.subOrders.map(so => {
            const { basePrice, isSpecial } = getProductPricing(
              so.clothId,
              so.variantId,
              so.clothPartialServiceId,
              so.variantPartialServiceId
            );

            if (basePrice !== null && !isSpecial) {
              const res = determineSubOrderPrice({
                basePriceNgn: basePrice,
                processingMultiplier: rule.multiplier,
                quantity: so.quantity,
                currencyMultiplier: currMult,
              });
              if (!res.isSpecial) {
                return { ...so, finalPrice: res.finalPrice };
              }
            }
            return so;
          });
        }
      }

      return updatedGroup;
    });

    updateOrderState(newGroups);
  };

  const handleSubOrderChange = (groupIdx: number, subIdx: number, field: keyof SubOrderEdit, value: any) => {
    if (!order) return;

    const newGroups = order.deliveryGroups.map((group, gIdx) => {
      if (gIdx !== groupIdx) return group;

      const newSubOrders = group.subOrders.map((sub, sIdx) => {
        if (sIdx !== subIdx) return sub;

        const updatedSub: SubOrderEdit = { ...sub, [field]: value };

        if (field === 'quantity') {
          const newQty = Math.max(1, parseInt(value) || 1);
          updatedSub.quantity = newQty;

          const { basePrice, isSpecial } = getProductPricing(
            sub.clothId,
            sub.variantId,
            sub.clothPartialServiceId,
            sub.variantPartialServiceId
          );

          const rule = processingRules.find(r => r.id === group.processingRuleId);
          const currMult = currencies.find(c => c.code === order.currencyCode)?.multiplier || 1;

          if (basePrice !== null && !isSpecial && rule) {
            const res = determineSubOrderPrice({
              basePriceNgn: basePrice,
              processingMultiplier: rule.multiplier,
              quantity: newQty,
              currencyMultiplier: currMult,
            });
            if (!res.isSpecial) {
              updatedSub.finalPrice = res.finalPrice;
            }
          } else if (sub.finalPrice !== null && sub.quantity > 0) {
            const unitPrice = sub.finalPrice / sub.quantity;
            updatedSub.finalPrice = Number((unitPrice * newQty).toFixed(2));
          }
        }

        return updatedSub;
      });

      return { ...group, subOrders: newSubOrders };
    });

    updateOrderState(newGroups);
  };

  const handleDeleteGroup = (groupIdx: number) => {
    if (!order) return;
    const newGroups = order.deliveryGroups.filter((_, idx) => idx !== groupIdx);
    if (newGroups.length === 0) {
      setError('Order must have at least one delivery group.');
      return;
    }
    updateOrderState(newGroups);
  };

  const handleDeleteSubOrder = (groupIdx: number, subIdx: number) => {
    if (!order) return;
    const group = order.deliveryGroups[groupIdx];
    if (group.subOrders.length <= 1) {
      setError('Each delivery group must have at least one suborder.');
      return;
    }

    const newGroups = order.deliveryGroups.map((g, idx) => {
      if (idx !== groupIdx) return g;
      return {
        ...g,
        subOrders: g.subOrders.filter((_, sIdx) => sIdx !== subIdx),
      };
    });

    updateOrderState(newGroups);
  };

  const handleAddGroup = () => {
    if (!order || processingRules.length === 0) return;
    const newGroup: DeliveryGroupEdit = {
      processingRuleId: processingRules[0].id,
      processingRuleName: processingRules[0].name,
      deliveryMode: 'both',
      pickAddressId: null,
      returnAddressId: null,
      pickdeliveryfee: 0,
      returndeliveryfee: 0,
      subOrders: [
        {
          name: '',
          quantity: 1,
          finalPrice: null,
        },
      ],
    };
    updateOrderState([...order.deliveryGroups, newGroup]);
    setTimeout(() => {
      groupsEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const openAddSubMenu = (groupIdx: number) => {
    setAddMenuGroupIdx(groupIdx);
    setMenuStage(1);
    setSelectedCloth(null);
    setSelectedVariant(null);
    setSelectedPartialService(null);
  };

  const closeAddSubMenu = () => {
    setAddMenuGroupIdx(null);
  };

  const handleClothSelect = (cloth: ClothListItem) => {
    setSelectedCloth(cloth);
    if (cloth.variants?.length || cloth.clothPartialServices?.length) {
      setMenuStage(2);
      setSelectedVariant(null);
      setSelectedPartialService(null);
    } else {
      addSuborderFromCloth(cloth, null, null, null);
      closeAddSubMenu();
    }
  };

  const handleVariantSelect = (variant: VariantItem) => {
    setSelectedVariant(variant);
    if (variant.variantPartialServices?.length) {
      setMenuStage(3);
      setSelectedPartialService(null);
    } else {
      addSuborderFromCloth(selectedCloth!, variant, null, null);
      closeAddSubMenu();
    }
  };

  const handleClothPartialServiceSelect = (ps: PartialServiceItem) => {
    addSuborderFromCloth(selectedCloth!, null, ps, null);
    closeAddSubMenu();
  };

  const handleVariantPartialServiceSelect = (ps: PartialServiceItem) => {
    addSuborderFromCloth(selectedCloth!, selectedVariant!, null, ps);
    closeAddSubMenu();
  };

  const addSuborderFromCloth = (
    cloth: ClothListItem,
    variant: VariantItem | null,
    clothPS: PartialServiceItem | null,
    variantPS: PartialServiceItem | null
  ) => {
    if (!order || addMenuGroupIdx === null) return;

    let name = cloth.name;
    let clothId: string | null = cloth.id;
    let variantId: string | null = null;
    let clothPartialServiceId: string | null = null;
    let variantPartialServiceId: string | null = null;
    let basePriceNgn: number | null = null;
    let isSpecial = false;

    if (variant) {
      name += ` - ${variant.name}`;
      variantId = variant.id;
      basePriceNgn = variant.price ?? null;
      isSpecial = variant.isspecial || false;
      if (variantPS) {
        name += ` (${variantPS.name})`;
        variantPartialServiceId = variantPS.id;
        basePriceNgn = variantPS.price ?? null;
        isSpecial = variantPS.isspecial || false;
      }
    } else if (clothPS) {
      name += ` (${clothPS.name})`;
      clothPartialServiceId = clothPS.id;
      basePriceNgn = clothPS.price ?? null;
      isSpecial = clothPS.isspecial || false;
    } else {
      basePriceNgn = cloth.price ?? null;
      isSpecial = cloth.isspecial || false;
    }

    const newSub: SubOrderEdit = {
      clothId,
      variantId,
      clothPartialServiceId,
      variantPartialServiceId,
      name,
      quantity: 1,
      finalPrice: null,
      priceFromProduct: basePriceNgn,
      isSpecial,
    };

    const group = order.deliveryGroups[addMenuGroupIdx];
    const rule = processingRules.find(r => r.id === group.processingRuleId);
    if (rule && basePriceNgn !== null && !isSpecial) {
      const currMult = currencies.find(c => c.code === order.currencyCode)?.multiplier || 1;
      const result = determineSubOrderPrice({
        basePriceNgn,
        processingMultiplier: rule.multiplier,
        quantity: newSub.quantity,
        currencyMultiplier: currMult,
      });
      if (!result.isSpecial) {
        newSub.finalPrice = result.finalPrice;
      }
    }

    const newGroups = order.deliveryGroups.map((g, idx) => {
      if (idx !== addMenuGroupIdx) return g;
      return {
        ...g,
        subOrders: [...g.subOrders, newSub],
      };
    });

    updateOrderState(newGroups);
    closeAddSubMenu();
  };

  const handleDiscountModeChange = (mode: 'code' | 'amount') => {
    setDiscountMode(mode);
    if (!order) return;
    if (mode === 'code') {
      updateOrderState(order.deliveryGroups, { mode: 'code', code: '' });
    } else {
      updateOrderState(order.deliveryGroups, { mode: 'amount', amount: order.discountAmount || 0 });
    }
  };

  const handleDiscountCodeSelect = (code: string) => {
    if (!order) return;
    updateOrderState(order.deliveryGroups, { mode: 'code', code });
  };

  const handleDiscountAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    const numericVal = isNaN(val) ? 0 : val;
    if (!order) return;
    updateOrderState(order.deliveryGroups, { mode: 'amount', amount: numericVal });
  };

  const isValid = useMemo(() => {
    if (!order) return false;
    for (const group of order.deliveryGroups) {
      if (!group.processingRuleId) return false;
      if (!group.deliveryMode) return false;
      for (const so of group.subOrders) {
        if (so.finalPrice === null || so.finalPrice <= 0) return false;
        if (!so.name) return false;
      }
    }
    return true;
  }, [order]);

  const handleSubmit = async () => {
    if (!order || !isValid) return;
    setSaving(true);
    setError(null);
    try {
      const payload: any = {
        currencyCode: order.currencyCode,
        deliveryGroups: order.deliveryGroups.map(dg => ({
          id: dg.id,
          deliveryMode: dg.deliveryMode,
          processingRuleId: dg.processingRuleId,
          pickAddressId:
            dg.deliveryMode === 'both' || dg.deliveryMode === 'pick' ? dg.pickAddressId : null,
          returnAddressId:
            dg.deliveryMode === 'both' || dg.deliveryMode === 'return' ? dg.returnAddressId : null,
          subOrders: dg.subOrders.map(so => ({
            id: so.id,
            clothId: so.clothId,
            variantId: so.variantId,
            clothPartialServiceId: so.clothPartialServiceId,
            variantPartialServiceId: so.variantPartialServiceId,
            quantity: so.quantity,
            finalPrice: so.finalPrice,
          })),
        })),
      };

      if (discountMode === 'code') {
        payload.discountRuleCode = order.discountRuleCode || null;
      } else {
        payload.discountAmount = order.discountAmount || 0;
      }

      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || 'Failed to save order');
      }

      onUpdate();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const formatPrice = (val: number) => (val || 0).toFixed(2);
  const currencySymbol = order?.currencyCode || '';

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
        <div className="text-white text-base sm:text-lg font-bold">Loading editor...</div>
      </div>
    );
  }

  // Edit is ONLY allowed if status is Initiated or Confirmed
  if (order && !['Initiated', 'Confirmed'].includes(order.status || 'Initiated')) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
        <div className="bg-white dark:bg-navy-deep p-5 sm:p-6 rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-md text-center space-y-4 border border-navy-deep/10 dark:border-white/10">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
          <h3 className="text-base sm:text-lg font-black uppercase">Order Locked From Editing</h3>
          <p className="text-xs text-slate-400">
            This order is currently in <b>{order.status}</b> status. Orders in paid, processing, or fulfilled stages cannot have items or pricing adjusted.
          </p>
          <button
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gold-polished text-white text-xs font-bold uppercase tracking-wider"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
        <div className="bg-white dark:bg-navy-deep p-6 rounded-2xl shadow-xl text-sm font-semibold">
          Failed to load order data.
        </div>
      </div>
    );
  }

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <motion.div
          className="w-full max-w-5xl max-h-[94vh] sm:max-h-[90vh] flex flex-col overflow-hidden bg-white dark:bg-navy-deep rounded-2xl sm:rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-700"
          initial={{ scale: 0.95, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.95, y: 20 }}
        >
          {/* Sticky Header */}
          <div className="flex items-start justify-between gap-3 p-4 sm:p-6 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-navy-deep shrink-0">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-2xl font-black uppercase tracking-tight break-all">
                Edit Order <span className="text-gold-polished">#{orderId}</span>
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Currency: <span className="font-semibold">{order.currencyCode}</span>
              </p>
            </div>
            <button
              onClick={onClose}
              aria-label="Close modal"
              className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-6 sm:space-y-8">
            {error && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-300 dark:border-red-500/40 text-red-700 dark:text-red-400 p-3 rounded-xl text-xs sm:text-sm break-words">
                {error}
              </div>
            )}

            {/* Discount Section */}
            <section className="space-y-3">
              <h3 className="text-xs sm:text-sm font-bold uppercase text-gray-500">Discount</h3>
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 sm:gap-3 items-center">
                <button
                  type="button"
                  onClick={() => handleDiscountModeChange('code')}
                  className={`px-4 py-2 sm:py-1.5 rounded-full text-xs font-bold uppercase transition-colors ${
                    discountMode === 'code'
                      ? 'bg-gold-polished text-white'
                      : 'bg-gray-200 dark:bg-gray-700'
                  }`}
                >
                  Discount Code
                </button>
                <button
                  type="button"
                  onClick={() => handleDiscountModeChange('amount')}
                  className={`px-4 py-2 sm:py-1.5 rounded-full text-xs font-bold uppercase transition-colors ${
                    discountMode === 'amount'
                      ? 'bg-gold-polished text-white'
                      : 'bg-gray-200 dark:bg-gray-700'
                  }`}
                >
                  Direct Amount
                </button>
              </div>

              {discountMode === 'code' ? (
                <select
                  value={order.discountRuleCode || ''}
                  onChange={(e) => handleDiscountCodeSelect(e.target.value)}
                  className="w-full truncate p-2.5 sm:p-2 border border-gray-300 dark:border-gray-600 rounded-xl sm:rounded-lg text-base sm:text-sm bg-white dark:bg-gray-800"
                >
                  <option value="">None (No Discount)</option>
                  {discountRules.map(rule => (
                    <option key={rule.id} value={rule.code}>
                      {rule.code} ({rule.type} {rule.percentage}%{rule.capNaira ? ` cap ₦${rule.capNaira}` : ''})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={order.discountAmount || ''}
                  onChange={handleDiscountAmountChange}
                  className="w-full p-2.5 sm:p-2 border border-gray-300 dark:border-gray-600 rounded-xl sm:rounded-lg text-base sm:text-sm bg-white dark:bg-gray-800"
                  placeholder="Enter discount amount"
                />
              )}
            </section>

            {/* Delivery Groups */}
            <section className="space-y-4 sm:space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-bold uppercase text-gray-500">Delivery Groups</h3>
                <button
                  type="button"
                  onClick={handleAddGroup}
                  className="flex items-center gap-1 text-xs font-bold uppercase text-gold-polished hover:text-gold-metallic"
                >
                  <Plus className="w-4 h-4 shrink-0" /> Add Group
                </button>
              </div>

              {order.deliveryGroups.map((group, gIdx) => (
                <div
                  key={group.id || gIdx}
                  className="border border-gray-200 dark:border-gray-700 rounded-2xl p-3 sm:p-4 space-y-4 bg-gray-50 dark:bg-gray-900"
                >
                  {/* Group Header Row */}
                  <div className="flex items-center justify-between gap-2 border-b border-gray-200 dark:border-gray-700 pb-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-gold-polished">
                      Group #{gIdx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteGroup(gIdx)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-red-500 hover:text-red-700 p-1 rounded-lg hover:bg-red-500/10"
                      title="Delete group"
                      aria-label={`Delete group ${gIdx + 1}`}
                    >
                      <Trash2 className="w-4 h-4" />
                      <span className="hidden sm:inline">Remove</span>
                    </button>
                  </div>

                  {/* Group Settings Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <label className="text-xs font-semibold block mb-1">Processing Rule</label>
                      <select
                        value={group.processingRuleId}
                        onChange={(e) => handleGroupChange(gIdx, 'processingRuleId', e.target.value)}
                        className="w-full truncate p-2 sm:p-1.5 border border-gray-300 dark:border-gray-600 rounded-lg text-base sm:text-sm bg-white dark:bg-gray-800"
                      >
                        {processingRules.map(rule => (
                          <option key={rule.id} value={rule.id}>
                            {rule.name} ({rule.multiplier}x)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="min-w-0">
                      <label className="text-xs font-semibold block mb-1">Delivery Mode</label>
                      <select
                        value={group.deliveryMode}
                        onChange={(e) => handleGroupChange(gIdx, 'deliveryMode', e.target.value)}
                        className="w-full p-2 sm:p-1.5 border border-gray-300 dark:border-gray-600 rounded-lg text-base sm:text-sm bg-white dark:bg-gray-800"
                      >
                        <option value="both">Pickup &amp; Return</option>
                        <option value="pick">Pickup Only</option>
                        <option value="return">Return Only</option>
                        <option value="none">No Delivery</option>
                      </select>
                    </div>

                    {(group.deliveryMode === 'both' || group.deliveryMode === 'pick') && (
                      <div className="min-w-0">
                        <label className="text-xs font-semibold block mb-1">Pick Address</label>
                        <select
                          value={group.pickAddressId || ''}
                          onChange={(e) => handleGroupChange(gIdx, 'pickAddressId', e.target.value || null)}
                          className="w-full truncate p-2 sm:p-1.5 border border-gray-300 dark:border-gray-600 rounded-lg text-base sm:text-sm bg-white dark:bg-gray-800"
                        >
                          <option value="">None (Store Drop-off)</option>
                          {customerAddresses.map(addr => (
                            <option key={addr.id} value={addr.id}>
                              {addr.label} - {addr.address || ''}{addr.isDefault ? ' (Primary)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {(group.deliveryMode === 'both' || group.deliveryMode === 'return') && (
                      <div className="min-w-0">
                        <label className="text-xs font-semibold block mb-1">Return Address</label>
                        <select
                          value={group.returnAddressId || ''}
                          onChange={(e) => handleGroupChange(gIdx, 'returnAddressId', e.target.value || null)}
                          className="w-full truncate p-2 sm:p-1.5 border border-gray-300 dark:border-gray-600 rounded-lg text-base sm:text-sm bg-white dark:bg-gray-800"
                        >
                          <option value="">None (Store Pickup)</option>
                          {customerAddresses.map(addr => (
                            <option key={addr.id} value={addr.id}>
                              {addr.label} - {addr.address || ''}{addr.isDefault ? ' (Primary)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Suborders */}
                  <div className="pl-2.5 sm:pl-3 border-l-2 border-gray-200 dark:border-gray-700 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase text-gray-500">Suborders</h4>
                      <button
                        type="button"
                        onClick={() => openAddSubMenu(gIdx)}
                        className="flex items-center gap-1 text-xs font-bold uppercase text-gold-polished"
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" /> Add Item
                      </button>
                    </div>

                    {group.subOrders.map((so, sIdx) => (
                      <div
                        key={so.id || sIdx}
                        className="bg-white dark:bg-gray-800 p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 space-y-2"
                      >
                        {/* Top line: Item name + delete */}
                        <div className="flex items-center gap-2">
                          <input
                            value={so.name}
                            placeholder="Item name"
                            className="flex-1 min-w-0 p-2 sm:p-1.5 border border-gray-200 dark:border-gray-700 rounded-lg text-sm bg-gray-50 dark:bg-gray-900"
                            disabled
                          />
                          <button
                            type="button"
                            onClick={() => handleDeleteSubOrder(gIdx, sIdx)}
                            className="text-red-500 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-500/10 shrink-0"
                            title="Delete suborder"
                            aria-label={`Delete suborder ${so.name || sIdx + 1}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Bottom line: Qty + Price side by side */}
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
                            <span className="text-[10px] text-gray-400 font-bold uppercase shrink-0">
                              Qty
                            </span>
                            <input
                              type="number"
                              min="1"
                              value={so.quantity}
                              onChange={(e) => handleSubOrderChange(gIdx, sIdx, 'quantity', e.target.value)}
                              className="w-full p-2 sm:p-1.5 border border-gray-300 dark:border-gray-600 rounded-lg text-base sm:text-sm bg-transparent"
                            />
                          </div>
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
                            <span className="text-[10px] text-gray-400 font-bold uppercase shrink-0">
                              Price
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={so.finalPrice ?? ''}
                              onChange={(e) => {
                                const val = e.target.value === '' ? null : parseFloat(e.target.value);
                                handleSubOrderChange(gIdx, sIdx, 'finalPrice', val);
                              }}
                              placeholder="Final price"
                              className={`w-full p-2 sm:p-1.5 border rounded-lg text-base sm:text-sm bg-transparent ${
                                so.finalPrice === null
                                  ? 'border-red-400'
                                  : 'border-gray-300 dark:border-gray-600'
                              }`}
                            />
                          </div>
                        </div>
                      </div>
                    ))}

                    {/* Cascading Add Menu */}
                    {addMenuGroupIdx === gIdx && (
                      <div className="bg-gray-100 dark:bg-gray-800 p-3 rounded-xl border border-gray-200 dark:border-gray-700 space-y-2 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          {menuStage > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                if (menuStage === 3) {
                                  setMenuStage(2);
                                  setSelectedPartialService(null);
                                } else if (menuStage === 2) {
                                  setMenuStage(1);
                                  setSelectedCloth(null);
                                }
                              }}
                              className="text-xs font-bold text-gray-500 hover:text-gray-700 shrink-0"
                            >
                              ← Back
                            </button>
                          )}
                          <span className="font-semibold text-xs sm:text-sm min-w-0">
                            {menuStage === 1
                              ? 'Select Cloth'
                              : menuStage === 2
                              ? 'Select Variant / Service'
                              : 'Select Variant Service'}
                          </span>
                          <button
                            type="button"
                            onClick={closeAddSubMenu}
                            aria-label="Close item picker"
                            className="ml-auto text-gray-500 hover:text-red-500 p-1 shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {menuStage === 1 && (
                          <div className="max-h-48 overflow-y-auto space-y-1">
                            {clothList.map(cloth => {
                              const hasChildren = !!(cloth.variants?.length || cloth.clothPartialServices?.length);
                              return (
                                <button
                                  type="button"
                                  key={cloth.id}
                                  onClick={() => {
                                    if (!cloth.disabled) {
                                      handleClothSelect(cloth);
                                    } else if (hasChildren) {
                                      setSelectedCloth(cloth);
                                      setMenuStage(2);
                                      setSelectedVariant(null);
                                      setSelectedPartialService(null);
                                    }
                                  }}
                                  disabled={cloth.disabled && !hasChildren}
                                  className={`w-full flex items-center justify-between gap-2 p-2 rounded-lg text-left text-xs sm:text-sm ${
                                    cloth.disabled ? 'opacity-60' : 'hover:bg-gray-200 dark:hover:bg-gray-700'
                                  } ${cloth.disabled && !hasChildren ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                                >
                                  <span className="break-words min-w-0">
                                    {cloth.name}{' '}
                                    {cloth.price ? `- ${formatPrice(cloth.price)}` : cloth.isspecial ? '(special price)' : ''}
                                  </span>
                                  {hasChildren && <ChevronRight className="w-4 h-4 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {menuStage === 2 && selectedCloth && (
                          <div className="max-h-48 overflow-y-auto space-y-1">
                            {selectedCloth.variants?.map(variant => {
                              const hasChildren = !!variant.variantPartialServices?.length;
                              return (
                                <button
                                  type="button"
                                  key={variant.id}
                                  onClick={() => {
                                    if (!variant.disabled) {
                                      handleVariantSelect(variant);
                                    } else if (hasChildren) {
                                      setSelectedVariant(variant);
                                      setMenuStage(3);
                                      setSelectedPartialService(null);
                                    }
                                  }}
                                  disabled={variant.disabled && !hasChildren}
                                  className={`w-full flex items-center justify-between gap-2 p-2 rounded-lg text-left text-xs sm:text-sm ${
                                    variant.disabled ? 'opacity-60' : 'hover:bg-gray-200 dark:hover:bg-gray-700'
                                  } ${variant.disabled && !hasChildren ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                                >
                                  <span className="break-words min-w-0">
                                    {variant.name}{' '}
                                    {variant.price ? `- ${formatPrice(variant.price)}` : variant.isspecial ? '(special price)' : ''}
                                  </span>
                                  {hasChildren && <ChevronRight className="w-4 h-4 shrink-0" />}
                                </button>
                              );
                            })}
                            {selectedCloth.clothPartialServices?.map(ps => (
                              <button
                                type="button"
                                key={ps.id}
                                onClick={() => handleClothPartialServiceSelect(ps)}
                                className="w-full flex items-center justify-between gap-2 p-2 rounded-lg text-left text-xs sm:text-sm hover:bg-gray-200 dark:hover:bg-gray-700"
                              >
                                <span className="break-words min-w-0">
                                  {ps.name}{' '}
                                  {ps.price ? `- ${formatPrice(ps.price)}` : '(special price)'}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        {menuStage === 3 && selectedVariant && (
                          <div className="max-h-48 overflow-y-auto space-y-1">
                            {selectedVariant.variantPartialServices?.map(ps => (
                              <button
                                type="button"
                                key={ps.id}
                                onClick={() => handleVariantPartialServiceSelect(ps)}
                                className="w-full flex items-center justify-between gap-2 p-2 rounded-lg text-left text-xs sm:text-sm hover:bg-gray-200 dark:hover:bg-gray-700"
                              >
                                <span className="break-words min-w-0">
                                  {ps.name}{' '}
                                  {ps.price ? `- ${formatPrice(ps.price)}` : '(special price)'}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Group Fees Display */}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-gray-600 dark:text-gray-400">
                    <span>Pickup Fee: {formatPrice(group.pickdeliveryfee)}</span>
                    <span>Return Fee: {formatPrice(group.returndeliveryfee)}</span>
                  </div>
                </div>
              ))}
              <div ref={groupsEndRef} />
            </section>

            {/* Real-time Totals */}
            <div className="bg-gray-100 dark:bg-gray-900 p-4 rounded-xl space-y-2 text-xs sm:text-sm">
              <div className="flex justify-between gap-2">
                <span>Service Total:</span>
                <span className="font-bold shrink-0 whitespace-nowrap">
                  {currencySymbol} {formatPrice(order.totalserviceamount)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Total Pickup Delivery Fee:</span>
                <span className="font-bold shrink-0 whitespace-nowrap">
                  {currencySymbol} {formatPrice(order.totalpickdeliveryfee)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Total Return Delivery Fee:</span>
                <span className="font-bold shrink-0 whitespace-nowrap">
                  {currencySymbol} {formatPrice(order.totalreturndeliveryfee)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Total Amount:</span>
                <span className="font-bold shrink-0 whitespace-nowrap">
                  {currencySymbol} {formatPrice(order.totalamount)}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-green-600 dark:text-green-400">
                <span>Discount Amount:</span>
                <span className="font-bold shrink-0 whitespace-nowrap">
                  -{currencySymbol} {formatPrice(order.discountAmount)}
                </span>
              </div>
              <div className="flex flex-wrap justify-between items-baseline gap-2 border-t border-gray-300 dark:border-gray-700 pt-2 text-sm sm:text-base">
                <span className="font-bold">Net Amount:</span>
                <span className="font-black break-words">
                  {currencySymbol} {formatPrice(order.netamount)}
                </span>
              </div>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3 p-4 sm:p-6 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-navy-deep shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-xl sm:rounded-lg border border-gray-300 dark:border-gray-600 text-xs sm:text-sm font-bold uppercase"
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!isValid || saving}
              className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-gold-polished text-white text-xs sm:text-sm font-bold uppercase disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}