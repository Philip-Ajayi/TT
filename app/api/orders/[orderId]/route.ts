// app/api/orders/[orderId]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';
import { hasRequiredScopes } from '@/lib/scopes';
import { calculateMilesDistance } from '@/lib/utils/geo';
import { determineSubOrderPrice, determineDeliveryFee, applyDiscountRule } from '@/lib/utils/order-helpers';
import { Prisma } from '@/generated/prisma/client';
import { sendCustomerNotificationEmail } from '@/lib/email';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const authCheck = await validateRouteAuth({ allowCustomer: true });
  if (authCheck.error) return authCheck.error;

  const { id, role, scopes, workplaceIds } = authCheck.user!;
  const { orderId } = await params;

  try {
    let whereClause: Prisma.OrderWhereInput = { id: orderId };

    if (role === 'customer') {
      whereClause = { id: orderId, userId: id };
    } else if (role === 'admin') {
      if (!hasRequiredScopes(role, scopes, ['orders:read'])) {
        return NextResponse.json(
          { message: 'Forbidden: Missing orders:read scope' },
          { status: 403 }
        );
      }
      if (workplaceIds.length === 0) {
        return NextResponse.json({ message: 'Order not found' }, { status: 404 });
      }
      whereClause = { id: orderId, companyAddressId: { in: workplaceIds } };
    }

    const order = await prisma.order.findFirst({
      where: whereClause,
      include: {
        user: { select: { name: true, email: true } },
        companyAddress: { select: { address: true } }, // 👈 Fetch the readable facility address
        deliveryGroups: {
          include: {
            subOrders: true,
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ message: 'Order not found' }, { status: 404 });
    }

    const response: any = {
      id: order.id,
      createdAt: order.createdAt,
      status: order.status,
      companyAddressId: order.companyAddressId,
      companyAddress: order.companyAddress?.address || null, // 👈 Readable company facility address
      invoiceIssued: order.invoiceIssued,
      currency: order.currencyCode,
      phoneNumber: order.phoneNumber,
      paymentDate: order.paymentDate,
      totalServiceAmount: order.totalserviceamount,
      totalPickDeliveryFee: order.totalpickdeliveryfee,
      totalReturnDeliveryFee: order.totalreturndeliveryfee,
      totalAmount: order.totalAmount,
      discountAmount: order.discountAmount,
      discountRuleCode: order.discountRuleCode,
      netAmount: order.netamount,
      customerName: order.user?.name || null,
      customerEmail: order.user?.email || null,
      deliveryGroups: order.deliveryGroups.map((dg) => ({
        id: dg.id,
        deliveryMode: dg.deliveryMode,
        processingRuleName: dg.processingRuleName,
        processingRuleId: dg.processingRuleId,
        pickAddressId: dg.pickAddressId,
        returnAddressId: dg.returnAddressId,
        pickdeliveryfee: dg.pickdeliveryfee,
        returndeliveryfee: dg.returndeliveryfee,
        pickdeliverycode: dg.pickdeliverycode,
        returndeliverycode: dg.returndeliverycode,
        status: dg.status,
        pickLocation: dg.pickLocation,
        returnLocation: dg.returnLocation,
        subOrders: dg.subOrders.map((so) => ({
          id: so.id,
          clothId: so.clothId,
          variantId: so.variantId,
          clothPartialServiceId: so.clothPartialServiceId,
          variantPartialServiceId: so.variantPartialServiceId,
          name: so.subOrderName,
          quantity: so.quantity,
          finalPrice: so.finalPrice,
          status: so.status,
        })),
      })),
    };

    return NextResponse.json(response);
  } catch (error) {
    return NextResponse.json(
      { message: 'Internal Server Error' },
      { status: 500 }
    );
  }
}

// ----------------------------------------------------------------------
// PUT handler
// ----------------------------------------------------------------------
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const authCheck = await validateRouteAuth({
    requiredScopes: ['orders:edit'],
  });
  if (authCheck.error) return authCheck.error;

  const { id: adminId, name: adminName, role, workplaceIds } = authCheck.user!;
  const { orderId } = await params;

  try {
    const existingOrder = await prisma.order.findFirst({
      where: { id: orderId },
      include: {
        deliveryGroups: {
          include: {
            subOrders: true,
          },
        },
      },
    });

    if (!existingOrder) {
      return NextResponse.json({ message: 'Order not found' }, { status: 404 });
    }

    if (!['Initiated', 'Confirmed'].includes(existingOrder.status)) {
      return NextResponse.json(
        { message: `Orders in "${existingOrder.status}" status are locked from editing.` },
        { status: 400 }
      );
    }

    if (
      role === 'admin' &&
      (!existingOrder.companyAddressId ||
        !workplaceIds.includes(existingOrder.companyAddressId))
    ) {
      return NextResponse.json(
        { message: 'Forbidden: Order is outside your assigned workplace' },
        { status: 403 }
      );
    }

    const wasAlreadyConfirmed = existingOrder.status === 'Confirmed';
    const body = await req.json();
    const {
      currencyCode,
      discountRuleCode,
      discountAmount,
      deliveryGroups: incomingGroups,
    } = body;

    const targetOrderStatus = 'Confirmed';

    // ---------- 2. CURRENCY CHANGE ----------
    let activeCurrencyCode = existingOrder.currencyCode;
    if (currencyCode && currencyCode !== existingOrder.currencyCode) {
      const newCurrency = await prisma.currency.findUnique({ where: { code: currencyCode } });
      if (!newCurrency) {
        return NextResponse.json({ message: 'Invalid currency code' }, { status: 400 });
      }
      const oldCurrency = await prisma.currency.findUnique({ where: { code: existingOrder.currencyCode } });
      if (!oldCurrency) {
        return NextResponse.json({ message: 'Current currency record missing' }, { status: 500 });
      }

      const ratio = new Prisma.Decimal(newCurrency.multiplier)
        .div(new Prisma.Decimal(oldCurrency.multiplier))
        .toNumber();

      const convert = (val: Prisma.Decimal | null) =>
        val !== null ? new Prisma.Decimal(val).times(ratio) : null;

      existingOrder.totalAmount = convert(existingOrder.totalAmount);
      existingOrder.totalpickdeliveryfee = convert(existingOrder.totalpickdeliveryfee);
      existingOrder.totalreturndeliveryfee = convert(existingOrder.totalreturndeliveryfee);
      existingOrder.totalserviceamount = convert(existingOrder.totalserviceamount);
      existingOrder.discountAmount = convert(existingOrder.discountAmount);
      existingOrder.netamount = convert(existingOrder.netamount);

      for (const dg of existingOrder.deliveryGroups) {
        for (const so of dg.subOrders) {
          so.finalPrice = convert(so.finalPrice);
        }
        dg.pickdeliveryfee = convert(dg.pickdeliveryfee) ?? new Prisma.Decimal(0);
        dg.returndeliveryfee = convert(dg.returndeliveryfee) ?? new Prisma.Decimal(0);
      }

      activeCurrencyCode = newCurrency.code;
    }

    // ---------- 3. PROCESS DELIVERY GROUPS ----------
    if (incomingGroups !== undefined) {
      const customerAddresses = await prisma.customerAddress.findMany({
        where: { userId: existingOrder.userId },
        select: { id: true },
      });
      const currentAddressIds = new Set(customerAddresses.map(a => a.id));

      const legacyAddressIds = new Set<string>();
      for (const dg of existingOrder.deliveryGroups) {
        if (dg.pickAddressId) legacyAddressIds.add(dg.pickAddressId);
        if (dg.returnAddressId) legacyAddressIds.add(dg.returnAddressId);
      }
      const allowedAddressIds = new Set([...currentAddressIds, ...legacyAddressIds]);

      const existingGroupsMap = new Map(existingOrder.deliveryGroups.map(g => [g.id, g]));
      const updatedGroups: any[] = [];

      for (const ig of incomingGroups) {
        if (!ig.deliveryMode || !ig.processingRuleId) {
          return NextResponse.json(
            { message: 'Each delivery group must have deliveryMode and processingRuleId' },
            { status: 400 }
          );
        }
        if (ig.pickAddressId && !allowedAddressIds.has(ig.pickAddressId)) {
          return NextResponse.json({ message: 'Invalid pickAddressId' }, { status: 400 });
        }
        if (ig.returnAddressId && !allowedAddressIds.has(ig.returnAddressId)) {
          return NextResponse.json({ message: 'Invalid returnAddressId' }, { status: 400 });
        }

        let group: any;
        const existingGroup = ig.id ? existingGroupsMap.get(ig.id) : undefined;

        if (existingGroup) {
          group = {
            ...existingGroup,
            deliveryMode: ig.deliveryMode,
            processingRuleId: ig.processingRuleId,
            pickAddressId: ig.pickAddressId ?? null,
            returnAddressId: ig.returnAddressId ?? null,
            status: null,
          };

          const incomingSubOrders = ig.subOrders || [];
          if (incomingSubOrders.length === 0) {
            return NextResponse.json(
              { message: 'Each delivery group must have at least one suborder' },
              { status: 400 }
            );
          }

          const existingSubOrdersMap = new Map(group.subOrders.map((so: any) => [so.id, so]));
          const newSubOrders = [];
          for (const iso of incomingSubOrders) {
            const existingSubOrder = iso.id ? existingSubOrdersMap.get(iso.id) : undefined;
            const prepared = await prepareSubOrder(
              iso,
              existingSubOrder,
              group.processingRuleId,
              activeCurrencyCode,
            );
            prepared.status = null;
            newSubOrders.push(prepared);
          }
          group.subOrders = newSubOrders;
        } else {
          if (!ig.subOrders || ig.subOrders.length === 0) {
            return NextResponse.json(
              { message: 'New delivery group must include at least one suborder' },
              { status: 400 }
            );
          }

          group = {
            id: generateGroupId(orderId),
            deliveryMode: ig.deliveryMode,
            processingRuleId: ig.processingRuleId,
            processingRuleName: null,
            pickAddressId: ig.pickAddressId ?? null,
            returnAddressId: ig.returnAddressId ?? null,
            pickLocation: null,
            returnLocation: null,
            miles: null,
            pickdeliveryfee: new Prisma.Decimal(0),
            returndeliveryfee: new Prisma.Decimal(0),
            groupNumber: 0,
            status: null,
            pickdeliverycode: null,
            returndeliverycode: null,
            subOrders: [] as any[],
          };

          for (const iso of ig.subOrders) {
            const prepared = await prepareSubOrder(
              iso,
              undefined,
              group.processingRuleId,
              activeCurrencyCode,
            );
            group.subOrders.push(prepared);
          }
        }

        const procRule = await prisma.processingRule.findUnique({ where: { id: group.processingRuleId } });
        group.processingRuleName = procRule?.name ?? null;

        updatedGroups.push(group);
      }

      (existingOrder as any).deliveryGroups = updatedGroups;
    }

    // ---------- 4. RECALCULATE DELIVERY FEES ----------
    const companyAddress = await prisma.companyAddress.findUnique({
      where: { id: existingOrder.companyAddressId ?? '' },
    });

    const deliverySetups1 = await prisma.deliverySetup1.findMany();
    const deliverySetups2 = await prisma.deliverySetup2.findMany();
    const mappedSetups1 = deliverySetups1.map(s => ({ miles: s.miles, pricePerMile: Number(s.pricePerMile) }));
    const mappedSetups2 = deliverySetups2.map(s => ({ quantity: s.quantity, multiplier: Number(s.multiplier) }));

    const currency = await prisma.currency.findUnique({ where: { code: activeCurrencyCode } });
    const currMult = Number(currency?.multiplier ?? 1);

    for (const dg of existingOrder.deliveryGroups) {
      const subOrders = dg.subOrders;
      const totalQuantity = subOrders.reduce((sum, so) => sum + so.quantity, 0);
      let pickFee = new Prisma.Decimal(0);
      let returnFee = new Prisma.Decimal(0);
      let miles = 0;

      if (dg.deliveryMode !== 'none') {
        if (dg.deliveryMode === 'both' || dg.deliveryMode === 'pick') {
          pickFee = await computeDeliveryFee(
            dg.pickAddressId,
            companyAddress,
            totalQuantity,
            currMult,
            mappedSetups1,
            mappedSetups2,
            dg.pickdeliveryfee ? Number(dg.pickdeliveryfee) : undefined,
            subOrders.reduce((s, so) => s + ((so as any).oldQuantity ?? so.quantity), 0),
          );
          if (dg.pickAddressId && companyAddress) {
            const addr = await prisma.customerAddress.findUnique({ where: { id: dg.pickAddressId } });
            if (addr) {
              miles += calculateMilesDistance(
                companyAddress.latitude, companyAddress.longitude,
                addr.latitude, addr.longitude,
              );
              dg.pickLocation = addr.address;
            }
          }
        }
        if (dg.deliveryMode === 'both' || dg.deliveryMode === 'return') {
          returnFee = await computeDeliveryFee(
            dg.returnAddressId,
            companyAddress,
            totalQuantity,
            currMult,
            mappedSetups1,
            mappedSetups2,
            dg.returndeliveryfee ? Number(dg.returndeliveryfee) : undefined,
            subOrders.reduce((s, so) => s + ((so as any).oldQuantity ?? so.quantity), 0),
          );
          if (dg.returnAddressId && companyAddress) {
            const addr = await prisma.customerAddress.findUnique({ where: { id: dg.returnAddressId } });
            if (addr) {
              miles += calculateMilesDistance(
                companyAddress.latitude, companyAddress.longitude,
                addr.latitude, addr.longitude,
              );
              dg.returnLocation = addr.address;
            }
          }
        }
      }

      dg.miles = dg.deliveryMode === 'none' ? null : miles;
      dg.pickdeliveryfee = pickFee;
      dg.returndeliveryfee = returnFee;
    }

    // ---------- 5. AGGREGATE TOTALS ----------
    let totalPickFee = new Prisma.Decimal(0);
    let totalReturnFee = new Prisma.Decimal(0);
    let totalServiceAmount = new Prisma.Decimal(0);
    for (const dg of existingOrder.deliveryGroups) {
      totalPickFee = totalPickFee.plus(dg.pickdeliveryfee ?? 0);
      totalReturnFee = totalReturnFee.plus(dg.returndeliveryfee ?? 0);
      for (const so of dg.subOrders) {
        totalServiceAmount = totalServiceAmount.plus(so.finalPrice ?? 0);
      }
    }
    const totalAmount = totalServiceAmount.plus(totalPickFee).plus(totalReturnFee);

    existingOrder.totalpickdeliveryfee = totalPickFee;
    existingOrder.totalreturndeliveryfee = totalReturnFee;
    existingOrder.totalserviceamount = totalServiceAmount;
    existingOrder.totalAmount = totalAmount;

    // ---------- 6. DISCOUNT HANDLING ----------
    if (discountAmount !== undefined) {
      const numericDiscount = new Prisma.Decimal(Math.max(0, Number(discountAmount) || 0));
      existingOrder.discountRuleId = null;
      existingOrder.discountRuleCode = null;
      existingOrder.discountAmount = numericDiscount;
      existingOrder.netamount = Prisma.Decimal.max(new Prisma.Decimal(0), totalAmount.minus(numericDiscount));
    } else if ('discountRuleCode' in body && discountRuleCode === null) {
      existingOrder.discountRuleId = null;
      existingOrder.discountRuleCode = null;
      existingOrder.discountAmount = new Prisma.Decimal(0);
      existingOrder.netamount = totalAmount;
    } else if (discountRuleCode) {
      const rule = await prisma.discountRule.findUnique({ where: { code: discountRuleCode, active: true } });
      if (!rule) {
        return NextResponse.json({ message: 'Invalid or inactive discount code' }, { status: 400 });
      }
      const deduction = applyDiscountRule({
        discountType: rule.type,
        percentage: Number(rule.percentage),
        capInNgn: rule.capNaira ? Number(rule.capNaira) : null,
        currencyMultiplier: currMult,
        currentServicesTotal: totalServiceAmount.toNumber(),
        currentPickDeliveryTotal: totalPickFee.toNumber(),
        currentReturnDeliveryTotal: totalReturnFee.toNumber(),
      });
      const totalDiscount = new Prisma.Decimal(
        deduction.servicesDiscount + deduction.pickDeliveryDiscount + deduction.returnDeliveryDiscount
      );
      existingOrder.discountRuleId = rule.id;
      existingOrder.discountRuleCode = rule.code;
      existingOrder.discountAmount = totalDiscount;
      existingOrder.netamount = Prisma.Decimal.max(new Prisma.Decimal(0), totalAmount.minus(totalDiscount));
    } else if (existingOrder.discountRuleId) {
      const rule = await prisma.discountRule.findUnique({ where: { id: existingOrder.discountRuleId } });
      if (rule) {
        const deduction = applyDiscountRule({
          discountType: rule.type,
          percentage: Number(rule.percentage),
          capInNgn: rule.capNaira ? Number(rule.capNaira) : null,
          currencyMultiplier: currMult,
          currentServicesTotal: totalServiceAmount.toNumber(),
          currentPickDeliveryTotal: totalPickFee.toNumber(),
          currentReturnDeliveryTotal: totalReturnFee.toNumber(),
        });
        const totalDiscount = new Prisma.Decimal(
          deduction.servicesDiscount + deduction.pickDeliveryDiscount + deduction.returnDeliveryDiscount
        );
        existingOrder.discountAmount = totalDiscount;
        existingOrder.netamount = Prisma.Decimal.max(new Prisma.Decimal(0), totalAmount.minus(totalDiscount));
      }
    } else {
      existingOrder.netamount = Prisma.Decimal.max(new Prisma.Decimal(0), totalAmount.minus(existingOrder.discountAmount ?? 0));
    }

    // ---------- 7. PERSIST TO DATABASE ----------
    let groupNumber = 1;
    for (const dg of existingOrder.deliveryGroups) {
      dg.groupNumber = groupNumber++;
    }

    const updatedOrder = await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: existingOrder.id },
        data: {
          deliveryGroups: { deleteMany: {} },
        },
      });

      const groupsCreateData = existingOrder.deliveryGroups.map((dg) => ({
        id: dg.id,
        deliveryMode: dg.deliveryMode,
        processingRuleId: dg.processingRuleId,
        processingRuleName: dg.processingRuleName,
        pickAddressId: dg.pickAddressId,
        pickLocation: dg.pickLocation,
        returnAddressId: dg.returnAddressId,
        returnLocation: dg.returnLocation,
        miles: dg.miles,
        pickdeliveryfee: dg.pickdeliveryfee,
        returndeliveryfee: dg.returndeliveryfee,
        groupNumber: dg.groupNumber,
        status: null,
        pickdeliverycode: dg.pickdeliverycode,
        returndeliverycode: dg.returndeliverycode,
        subOrders: {
          create: dg.subOrders.map((so: any) => ({
            clothId: so.clothId || null,
            variantId: so.variantId || null,
            clothPartialServiceId: so.clothPartialServiceId || null,
            variantPartialServiceId: so.variantPartialServiceId || null,
            quantity: so.quantity,
            finalPrice: so.finalPrice,
            subOrderName: so.subOrderName,
            status: null,
          })),
        },
      }));

      const result = await tx.order.update({
        where: { id: existingOrder.id },
        data: {
          status: targetOrderStatus,
          currencyCode: activeCurrencyCode,
          totalAmount: existingOrder.totalAmount,
          totalpickdeliveryfee: existingOrder.totalpickdeliveryfee,
          totalreturndeliveryfee: existingOrder.totalreturndeliveryfee,
          totalserviceamount: existingOrder.totalserviceamount,
          discountAmount: existingOrder.discountAmount,
          netamount: existingOrder.netamount,
          discountRuleId: existingOrder.discountRuleId,
          discountRuleCode: existingOrder.discountRuleCode,
          deliveryGroups: {
            create: groupsCreateData,
          },
        },
        include: {
          deliveryGroups: {
            include: {
              subOrders: true,
            },
          },
        },
      });

      // Audit log
      const actionType = wasAlreadyConfirmed ? 'ORDER_RECONFIRMED' : 'ORDER_CONFIRMED';
      const logDetails = wasAlreadyConfirmed
        ? `Order #${orderId} modified & reconfirmed by ${adminName || 'Admin'}. New Net: ${existingOrder.netamount}`
        : `Order #${orderId} reviewed and confirmed by ${adminName || 'Admin'}. Net: ${existingOrder.netamount}`;

      await tx.adminLog.create({
        data: {
          adminId,
          adminName: adminName || 'Admin',
          orderId: existingOrder.id,
          action: actionType,
          details: logDetails,
        },
      });

      // Customer Notification: Confirmed -> Please Pay
      const notifTitle = wasAlreadyConfirmed ? 'Order Pricing Updated - Please Review' : 'Order Confirmed - Please Proceed to Payment';
      const notifMessage = wasAlreadyConfirmed
        ? `Your order #${orderId} has been updated with reconfirmed pricing. Total Due: ${activeCurrencyCode} ${existingOrder.netamount}. Please review and pay: /orders/${orderId}`
        : `Your order #${orderId} has been confirmed! Total Due: ${activeCurrencyCode} ${existingOrder.netamount}. Please proceed to payment: /orders/${orderId}`;

      await tx.notification.create({
        data: {
          userId: existingOrder.userId,
          title: notifTitle,
          message: notifMessage,
          type: 'ORDER_CONFIRMED',
          orderId,
        },
      });

      return result;
    });

    const customer = await prisma.user.findUnique({
      where: { id: updatedOrder.userId },
      select: { name: true, email: true },
    });

    // Send customer email to pay
    if (customer?.email) {
      sendCustomerNotificationEmail({
        email: customer.email,
        customerName: customer.name,
        title: wasAlreadyConfirmed ? 'Order Pricing Updated' : 'Order Confirmed - Payment Required',
        message: wasAlreadyConfirmed
          ? `Your order #${orderId} has been updated with reconfirmed pricing. Total Due: ${activeCurrencyCode} ${updatedOrder.netamount}. Please review your invoice and pay at: /orders/${orderId}`
          : `Your order #${orderId} has been reviewed and confirmed! Total Due: ${activeCurrencyCode} ${updatedOrder.netamount}. Please complete your payment at: /orders/${orderId}`,
        orderId,
      }).catch((err) => console.error('Failed to send confirmation email:', err));
    }

    const response: any = {
      id: updatedOrder.id,
      createdAt: updatedOrder.createdAt,
      status: updatedOrder.status,
      companyAddressId: updatedOrder.companyAddressId,
      currency: updatedOrder.currencyCode,
      phoneNumber: updatedOrder.phoneNumber,
      customerName: customer?.name || null,
      customerEmail: customer?.email || null,
      totalServiceAmount: updatedOrder.totalserviceamount,
      totalPickDeliveryFee: updatedOrder.totalpickdeliveryfee,
      totalReturnDeliveryFee: updatedOrder.totalreturndeliveryfee,
      totalAmount: updatedOrder.totalAmount,
      discountAmount: updatedOrder.discountAmount,
      discountRuleCode: updatedOrder.discountRuleCode,
      netAmount: updatedOrder.netamount,
      deliveryGroups: updatedOrder.deliveryGroups.map((dg) => ({
        id: dg.id,
        deliveryMode: dg.deliveryMode,
        processingRuleName: dg.processingRuleName,
        processingRuleId: dg.processingRuleId,
        pickdeliveryfee: dg.pickdeliveryfee,
        returndeliveryfee: dg.returndeliveryfee,
        pickdeliverycode: dg.pickdeliverycode,
        returndeliverycode: dg.returndeliverycode,
        status: dg.status,
        pickLocation: dg.pickLocation,
        returnLocation: dg.returnLocation,
        subOrders: dg.subOrders.map((so) => ({
          id: so.id,
          name: so.subOrderName,
          quantity: so.quantity,
          finalPrice: so.finalPrice,
          status: so.status,
        })),
      })),
    };

    return NextResponse.json(response);
  } catch (error: any) {
    console.error('Order update error:', error);
    return NextResponse.json({ message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

// ----------------------------------------------------------------------
// HELPER FUNCTIONS
// ----------------------------------------------------------------------

function generateGroupId(orderId: string): string {
  return `${orderId}-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
}

async function prepareSubOrder(
  incoming: any,
  existing: any,
  processingRuleId: string,
  currencyCode: string,
) {
  const clothId = incoming.clothId ?? existing?.clothId ?? null;
  const variantId = incoming.variantId ?? existing?.variantId ?? null;
  const clothPartialServiceId = incoming.clothPartialServiceId ?? existing?.clothPartialServiceId ?? null;
  const variantPartialServiceId = incoming.variantPartialServiceId ?? existing?.variantPartialServiceId ?? null;

  if (!clothId && !variantId && !clothPartialServiceId && !variantPartialServiceId) {
    throw new Error('Suborder must reference a product (cloth, variant, or partial service)');
  }

  const quantity = incoming.quantity ?? existing?.quantity;
  if (!quantity || quantity < 1) {
    throw new Error('Suborder quantity must be positive');
  }

  let basePriceNgn: number | null = null;
  let productName = '';
  if (variantId) {
    const variant = await prisma.variant.findUnique({
      where: { id: variantId },
      include: { cloth: true },
    });
    if (variant) {
      basePriceNgn = variant.isPriceNull ? null : Number(variant.price);
      productName = `${variant.cloth.name} - ${variant.name}`;
    }
  } else if (clothId) {
    const cloth = await prisma.cloth.findUnique({ where: { id: clothId } });
    if (cloth) {
      basePriceNgn = cloth.isPriceNull ? null : Number(cloth.basePrice);
      productName = cloth.name;
    }
  } else if (clothPartialServiceId) {
    const ps = await prisma.clothPartialService.findUnique({
      where: { id: clothPartialServiceId },
      include: { cloth: true },
    });
    if (ps) {
      basePriceNgn = Number(ps.price);
      productName = `${ps.cloth.name} (${ps.name})`;
    }
  } else if (variantPartialServiceId) {
    const ps = await prisma.variantPartialService.findUnique({
      where: { id: variantPartialServiceId },
      include: { variant: { include: { cloth: true } } },
    });
    if (ps) {
      basePriceNgn = Number(ps.price);
      productName = `${ps.variant.cloth.name} - ${ps.variant.name} (${ps.name})`;
    }
  }

  let processingMultiplier = 0;
  const procRule = await prisma.processingRule.findUnique({ where: { id: processingRuleId } });
  if (procRule) {
    processingMultiplier = Number(procRule.multiplier);
  }

  const currency = await prisma.currency.findUnique({ where: { code: currencyCode } });
  const currMult = Number(currency?.multiplier ?? 1);

  let finalPrice: number | null = null;
  if (incoming.finalPrice !== undefined) {
    finalPrice = incoming.finalPrice;
  } else if (basePriceNgn !== null && procRule) {
    const result = determineSubOrderPrice({
      basePriceNgn,
      processingMultiplier,
      quantity,
      currencyMultiplier: currMult,
    });
    finalPrice = result.isSpecial ? null : result.finalPrice;
  } else if (existing) {
    if (existing.finalPrice && existing.quantity) {
      finalPrice = (Number(existing.finalPrice) / existing.quantity) * quantity;
    } else {
      throw new Error('Cannot determine final price; please provide finalPrice explicitly');
    }
  } else {
    throw new Error('Missing product price and no existing suborder to scale from; finalPrice must be provided');
  }

  if (finalPrice === null) {
    throw new Error('finalPrice is required for this suborder (no product price available)');
  }

  return {
    id: existing?.id,
    clothId,
    variantId,
    clothPartialServiceId,
    variantPartialServiceId,
    quantity,
    finalPrice: new Prisma.Decimal(finalPrice),
    subOrderName: productName || existing?.subOrderName || '',
    status: existing?.status,
    oldQuantity: existing?.quantity,
  };
}

async function computeDeliveryFee(
  addressId: string | null,
  companyAddress: any,
  totalQuantity: number,
  currMult: number,
  setups1: any[],
  setups2: any[],
  existingFee?: number,
  oldTotalQuantity?: number,
): Promise<Prisma.Decimal> {
  if (!addressId || !companyAddress) return new Prisma.Decimal(0);

  const address = await prisma.customerAddress.findUnique({ where: { id: addressId } });
  if (!address) {
    if (existingFee !== undefined && oldTotalQuantity && oldTotalQuantity > 0) {
      return new Prisma.Decimal((existingFee / oldTotalQuantity) * totalQuantity);
    }
    return new Prisma.Decimal(0);
  }

  const miles = calculateMilesDistance(
    companyAddress.latitude, companyAddress.longitude,
    address.latitude, address.longitude,
  );

  const fee = determineDeliveryFee({
    miles,
    totalQuantity,
    deliverySetups1: setups1,
    deliverySetups2: setups2,
    currencyMultiplier: currMult,
  });

  return new Prisma.Decimal(fee);
}