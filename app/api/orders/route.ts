// app/api/orders/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';
import { hasRequiredScopes } from '@/lib/scopes';
import { calculateMilesDistance } from '@/lib/utils/geo';
import { determineSubOrderPrice, determineDeliveryFee, applyDiscountRule } from '@/lib/utils/order-helpers';
import { sendCustomerNotificationEmail, sendAdminOrderEventEmail } from '@/lib/email';

export async function GET(req: Request) {
  const authCheck = await validateRouteAuth({ allowCustomer: true });
  if (authCheck.error) return authCheck.error;

  const { id, role, scopes, workplaceIds } = authCheck.user!;

  const url = new URL(req.url);
  const type = url.searchParams.get('type');
  const status = url.searchParams.get('status');
  const startDate = url.searchParams.get('startDate');
  const endDate = url.searchParams.get('endDate');
  const search = (url.searchParams.get('search') || '').trim();
  const requestedWorkplaceId = url.searchParams.get('workplaceId');
  const page = parseInt(url.searchParams.get('page') || '1', 10) || 1;
  const pageSize = 20;
  const skip = (page - 1) * pageSize;

  let whereClause: any = {};

  if (status && status !== 'All') {
    whereClause.status = status;
  }

  if (startDate || endDate) {
    whereClause.createdAt = {};
    if (startDate) whereClause.createdAt.gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      whereClause.createdAt.lte = end;
    }
  }

  if (search) {
    whereClause.OR = [
      { id: { contains: search, mode: 'insensitive' } },
      { user: { name: { contains: search, mode: 'insensitive' } } },
      { user: { email: { contains: search, mode: 'insensitive' } } },
    ];
  }

  let availableWorkplaces: { id: string; address: string }[] = [];

  if (role === 'customer' || type === 'customer') {
    whereClause.userId = id;
  } else {
    if (!hasRequiredScopes(role, scopes, ['orders:read'])) {
      return NextResponse.json({ message: 'Forbidden: Missing orders:read scope' }, { status: 403 });
    }

    if (role === 'superadmin') {
      availableWorkplaces = await prisma.companyAddress.findMany({
        where: { isActive: true },
        select: { id: true, address: true },
        orderBy: { address: 'asc' },
      });

      if (requestedWorkplaceId) {
        whereClause.companyAddressId = requestedWorkplaceId;
      }
    } else {
      if (workplaceIds.length === 0) {
        return NextResponse.json({
          orders: [],
          totalCount: 0,
          page,
          pageSize,
          totalPages: 0,
          availableWorkplaces: [],
        });
      }

      availableWorkplaces = await prisma.companyAddress.findMany({
        where: { id: { in: workplaceIds }, isActive: true },
        select: { id: true, address: true },
        orderBy: { address: 'asc' },
      });

      if (requestedWorkplaceId) {
        if (!workplaceIds.includes(requestedWorkplaceId)) {
          return NextResponse.json({ message: 'Forbidden: Unauthorized workplace access' }, { status: 403 });
        }
        whereClause.companyAddressId = requestedWorkplaceId;
      } else {
        whereClause.companyAddressId = { in: workplaceIds };
      }
    }
  }

  try {
    const [orders, totalCount] = await Promise.all([
      prisma.order.findMany({
        where: whereClause,
        select: {
          id: true,
          createdAt: true,
          status: true,
          currencyCode: true,
          netamount: true,
          paymentDate: true,
          companyAddressId: true,
          user: {
            select: { name: true, email: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
      prisma.order.count({ where: whereClause }),
    ]);

    const formatted = orders.map((order) => ({
      id: order.id,
      createdAt: order.createdAt,
      status: order.status,
      currency: order.currencyCode,
      netAmount: order.netamount,
      paymentDate: order.paymentDate,
      companyAddressId: order.companyAddressId,
      customerName: order.user?.name || null,
      customerEmail: order.user?.email || null,
    }));

    return NextResponse.json({
      orders: formatted,
      totalCount,
      page,
      pageSize,
      totalPages: Math.ceil(totalCount / pageSize),
      availableWorkplaces,
    });
  } catch (error) {
    console.error('Orders fetch error:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authCheck = await validateRouteAuth(true);
  if (authCheck.error) return authCheck.error;
  const user = authCheck.session.user as any;

  try {
    const { phoneNumber, currencyId, customerAddressId, discountRuleCode, cartItems } = await req.json();
    if (!phoneNumber || !currencyId || !cartItems || !cartItems.length) {
      return NextResponse.json({ message: 'Missing required checkout order payloads' }, { status: 400 });
    }

    const currency = await prisma.currency.findUnique({ where: { id: currencyId } });
    if (!currency) {
      return NextResponse.json({ message: 'Invalid currency specified' }, { status: 400 });
    }

    const defaultCustomerAddress = await prisma.customerAddress.findFirst({
      where: { userId: user.id, isDefault: true },
    });

    const activeCompanyAddresses = await prisma.companyAddress.findMany({ where: { isActive: true } });
    if (!activeCompanyAddresses.length) {
      return NextResponse.json({ message: 'No active company deployment centers found' }, { status: 400 });
    }

    let activeCompanyAddress = activeCompanyAddresses[0];

    if (defaultCustomerAddress) {
      let shortestDistance = Infinity;
      for (const address of activeCompanyAddresses) {
        const distance = calculateMilesDistance(
          defaultCustomerAddress.latitude,
          defaultCustomerAddress.longitude,
          address.latitude,
          address.longitude
        );
        if (distance < shortestDistance) {
          shortestDistance = distance;
          activeCompanyAddress = address;
        }
      }
    }

    const currMult = Number(currency.multiplier);

    let customerPrefix = user.email.replace(/[^a-zA-Z0-9]/g, '').substring(0, 5).toLowerCase();
    const existingPrefix = await prisma.customerOrderSequence.findUnique({ where: { customerPrefix } });
    if (existingPrefix) {
      const uniqueCounter = await prisma.customerOrderSequence.count();
      customerPrefix = `${customerPrefix}${String(uniqueCounter).padStart(3, '0')}`;
    }
    await prisma.customerOrderSequence.upsert({
      where: { customerPrefix },
      update: { lastOrderNumber: { increment: 1 } },
      create: { customerPrefix, lastOrderNumber: 1 },
    });
    const counter = await prisma.orderNumberCounter.upsert({
      where: { customerId: user.id },
      update: { currentNthOrder: { increment: 1 } },
      create: { customerId: user.id, currentNthOrder: 1 },
    });
    const formattedNth = String(counter.currentNthOrder).padStart(4, '0');
    const customOrderId = `${customerPrefix}-${formattedNth}`;

    const parsedSubOrders: any[] = [];
    let containsSpecialOrder = false;
    for (const item of cartItems) {
      const procRule = await prisma.processingRule.findUnique({ where: { id: item.processingRuleId } });
      if (!procRule) return NextResponse.json({ message: 'Invalid processing rule specification' }, { status: 400 });

      let basePriceNgn: number | null = null;
      let calculatedName = '';

      if (item.type === 'cloth' && !item.variantId && !item.clothPartialServiceId && !item.variantPartialServiceId) {
        const target = await prisma.cloth.findUnique({ where: { id: item.clothId } });
        basePriceNgn = target?.basePrice ? Number(target.basePrice) : null;
        calculatedName = target?.name || '';
      } else if (item.type === 'variant' && !item.clothPartialServiceId && !item.variantPartialServiceId) {
        const target = await prisma.variant.findUnique({ where: { id: item.variantId }, include: { cloth: true } });
        basePriceNgn = target?.price ? Number(target.price) : null;
        calculatedName = `${target?.cloth.name} - ${target?.name}`;
      } else if (item.type === 'clothPartialService') {
        const target = await prisma.clothPartialService.findUnique({ where: { id: item.clothPartialServiceId }, include: { cloth: true } });
        basePriceNgn = target ? Number(target.price) : null;
        calculatedName = `${target?.cloth.name} (${target?.name})`;
      } else if (item.type === 'variantPartialService') {
        const target = await prisma.variantPartialService.findUnique({ where: { id: item.variantPartialServiceId }, include: { variant: { include: { cloth: true } } } });
        basePriceNgn = target ? Number(target.price) : null;
        calculatedName = `${target?.variant.cloth.name} - ${target?.variant.name} (${target?.name})`;
      }

      const { finalPrice, isSpecial } = determineSubOrderPrice({
        basePriceNgn,
        processingMultiplier: Number(procRule.multiplier),
        quantity: item.quantity,
        currencyMultiplier: currMult,
      });
      if (isSpecial) containsSpecialOrder = true;

      parsedSubOrders.push({
        clothId: item.clothId || null,
        variantId: item.variantId || null,
        clothPartialServiceId: item.clothPartialServiceId || null,
        variantPartialServiceId: item.variantPartialServiceId || null,
        processingRuleId: item.processingRuleId,
        processingRuleName: procRule.name,
        quantity: item.quantity,
        finalPrice: isSpecial ? null : finalPrice,
        deliveryMode: item.deliveryMode || 'none',
        pickAddressId: item.pickAddressId || customerAddressId || defaultCustomerAddress?.id || null,
        returnAddressId: item.returnAddressId || customerAddressId || defaultCustomerAddress?.id || null,
        name: calculatedName,
      });
    }

    const trackingGroupsMap = new Map<string, any[]>();
    for (const sub of parsedSubOrders) {
      let key = '';
      if (sub.deliveryMode === 'none') {
        key = `none-no_address-${sub.processingRuleId}`;
      } else if (sub.deliveryMode === 'both') {
        key = `both-${sub.pickAddressId}-${sub.returnAddressId}-${sub.processingRuleId}`;
      } else {
        const targetedAddressId = sub.deliveryMode === 'pick' ? sub.pickAddressId : sub.returnAddressId;
        key = `${sub.deliveryMode}-${targetedAddressId}-${sub.processingRuleId}`;
      }

      if (!trackingGroupsMap.has(key)) trackingGroupsMap.set(key, []);
      trackingGroupsMap.get(key)!.push(sub);
    }

    const deliverySetups1 = await prisma.deliverySetup1.findMany();
    const deliverySetups2 = await prisma.deliverySetup2.findMany();
    const mappedSetups1 = deliverySetups1.map((s) => ({ miles: s.miles, pricePerMile: Number(s.pricePerMile) }));
    const mappedSetups2 = deliverySetups2.map((s) => ({ quantity: s.quantity, multiplier: Number(s.multiplier) }));

    const createdGroupsPayload: any[] = [];
    let accumulatedTotalPickFee = 0;
    let accumulatedTotalReturnFee = 0;
    let groupSequenceCounter = 1;

    for (const [key, subsUnderGroup] of trackingGroupsMap.entries()) {
      const parts = key.split('-');
      const mode = parts[0];

      let totalMiles = 0;
      let pickdeliveryfee = 0;
      let returndeliveryfee = 0;
      let pickAddressId: string | null = null;
      let returnAddressId: string | null = null;
      let pickLocation: string | null = null;
      let returnLocation: string | null = null;

      const totalQuantityInGroup = subsUnderGroup.reduce((sum, sub) => sum + sub.quantity, 0);
      if (mode !== 'none') {
        if (mode === 'both') {
          pickAddressId = parts[1] !== 'null' ? parts[1] : null;
          returnAddressId = parts[2] !== 'null' ? parts[2] : null;

          if (pickAddressId) {
            const pickAddr = await prisma.customerAddress.findUnique({ where: { id: pickAddressId } });
            if (pickAddr) {
              pickLocation = pickAddr.address;
              const pMiles = calculateMilesDistance(activeCompanyAddress.latitude, activeCompanyAddress.longitude, pickAddr.latitude, pickAddr.longitude);
              totalMiles += pMiles;
              pickdeliveryfee = determineDeliveryFee({ miles: pMiles, totalQuantity: totalQuantityInGroup, deliverySetups1: mappedSetups1, deliverySetups2: mappedSetups2, currencyMultiplier: currMult });
            }
          }
          if (returnAddressId) {
            const returnAddr = await prisma.customerAddress.findUnique({ where: { id: returnAddressId } });
            if (returnAddr) {
              returnLocation = returnAddr.address;
              const rMiles = calculateMilesDistance(activeCompanyAddress.latitude, activeCompanyAddress.longitude, returnAddr.latitude, returnAddr.longitude);
              totalMiles += rMiles;
              returndeliveryfee = determineDeliveryFee({ miles: rMiles, totalQuantity: totalQuantityInGroup, deliverySetups1: mappedSetups1, deliverySetups2: mappedSetups2, currencyMultiplier: currMult });
            }
          }
        } else {
          const specificAddrId = parts[1];
          if (mode === 'pick') pickAddressId = specificAddrId;
          if (mode === 'return') returnAddressId = specificAddrId;
          const targetAddr = await prisma.customerAddress.findUnique({ where: { id: specificAddrId } });
          if (targetAddr) {
            const loc = targetAddr.address;
            totalMiles = calculateMilesDistance(activeCompanyAddress.latitude, activeCompanyAddress.longitude, targetAddr.latitude, targetAddr.longitude);
            const calculatedFee = determineDeliveryFee({ miles: totalMiles, totalQuantity: totalQuantityInGroup, deliverySetups1: mappedSetups1, deliverySetups2: mappedSetups2, currencyMultiplier: currMult });
            if (mode === 'pick') {
              pickLocation = loc;
              pickdeliveryfee = calculatedFee;
            }
            if (mode === 'return') {
              returnLocation = loc;
              returndeliveryfee = calculatedFee;
            }
          }
        }
        accumulatedTotalPickFee += pickdeliveryfee;
        accumulatedTotalReturnFee += returndeliveryfee;
      }

      const needsPickup = mode === 'pick' || mode === 'both';
      const groupPickCode = needsPickup
        ? 'PICK-' + Math.random().toString(36).substring(2, 8).toUpperCase()
        : null;

      const groupPayload: any = {
        id: `${customOrderId}-${String(groupSequenceCounter).padStart(3, '0')}`,
        deliveryMode: mode,
        processingRuleId: subsUnderGroup[0].processingRuleId,
        processingRuleName: subsUnderGroup[0].processingRuleName,
        miles: mode === 'none' ? null : totalMiles,
        pickdeliveryfee,
        returndeliveryfee,
        groupNumber: groupSequenceCounter++,
        pickLocation,
        returnLocation,
        pickAddressId,
        returnAddressId,
        pickdeliverycode: groupPickCode,
        subOrders: subsUnderGroup,
      };

      createdGroupsPayload.push(groupPayload);
    }

    let totalserviceamount: number | null = containsSpecialOrder ? null : parsedSubOrders.reduce((sum, s) => sum + (s.finalPrice || 0), 0);
    let orderPickFee = accumulatedTotalPickFee;
    let orderReturnFee = accumulatedTotalReturnFee;

    const initialTotalAmount = containsSpecialOrder || totalserviceamount === null
      ? null
      : (orderPickFee + orderReturnFee + totalserviceamount);

    let totalDiscountSubtracted = 0;
    let linkedDiscountId: string | null = null;
    let linkedDiscountCode: string | null = null;

    if (discountRuleCode) {
      const coupon = await prisma.discountRule.findUnique({ where: { code: discountRuleCode, active: true } });
      if (coupon) {
        linkedDiscountId = coupon.id;
        linkedDiscountCode = coupon.code;
        const deductions = applyDiscountRule({
          discountType: coupon.type,
          percentage: Number(coupon.percentage),
          capInNgn: coupon.capNaira ? Number(coupon.capNaira) : null,
          currencyMultiplier: currMult,
          currentServicesTotal: totalserviceamount || 0,
          currentPickDeliveryTotal: orderPickFee,
          currentReturnDeliveryTotal: orderReturnFee,
        });

        totalDiscountSubtracted = deductions.servicesDiscount + deductions.pickDeliveryDiscount + deductions.returnDeliveryDiscount;

        if (totalserviceamount !== null) totalserviceamount -= deductions.servicesDiscount;
        orderPickFee -= deductions.pickDeliveryDiscount;
        orderReturnFee -= deductions.returnDeliveryDiscount;
      }
    }

    const netamount = initialTotalAmount !== null && totalDiscountSubtracted !== null
      ? initialTotalAmount - totalDiscountSubtracted
      : null;

    await prisma.order.create({
      data: {
        id: customOrderId,
        userId: user.id,
        phoneNumber,
        currencyCode: currency.code,
        totalAmount: initialTotalAmount,
        totalpickdeliveryfee: orderPickFee,
        totalreturndeliveryfee: orderReturnFee,
        totalserviceamount,
        netamount,
        discountAmount: containsSpecialOrder ? null : totalDiscountSubtracted,
        status: 'Initiated',
        discountRuleId: linkedDiscountId,
        discountRuleCode: linkedDiscountCode,
        companyAddressId: activeCompanyAddress.id,
        deliveryGroups: {
          create: createdGroupsPayload.map((g) => ({
            id: g.id,
            deliveryMode: g.deliveryMode,
            processingRuleId: g.processingRuleId,
            processingRuleName: g.processingRuleName,
            pickAddressId: g.pickAddressId,
            pickLocation: g.pickLocation,
            returnAddressId: g.returnAddressId,
            returnLocation: g.returnLocation,
            miles: g.miles,
            pickdeliveryfee: g.pickdeliveryfee,
            returndeliveryfee: g.returndeliveryfee,
            groupNumber: g.groupNumber,
            pickdeliverycode: g.pickdeliverycode,
            returndeliverycode: null,
            status: null,
            subOrders: {
              create: g.subOrders.map((s: any) => ({
                clothId: s.clothId,
                variantId: s.variantId,
                clothPartialServiceId: s.clothPartialServiceId,
                variantPartialServiceId: s.variantPartialServiceId,
                quantity: s.quantity,
                finalPrice: s.finalPrice,
                subOrderName: s.name,
                status: null,
              })),
            },
          })),
        },
      },
    });

    // 1. Customer Notification (Initiated)
    const hasAnyPickup = createdGroupsPayload.some((g: any) => g.pickdeliverycode);
    let customerNotifMsg = `Your order #${customOrderId} has been received. Please await staff confirmation before payment.`;
    if (hasAnyPickup) {
      customerNotifMsg = `Your order #${customOrderId} has been received. Staff will verify your laundry before confirming payment. Keep your pickup security code ready for our rider.`;
    }

    await prisma.notification.create({
      data: {
        userId: user.id,
        title: 'Order Received - Awaiting Confirmation',
        message: customerNotifMsg,
        type: 'ORDER_INITIATED',
        orderId: customOrderId,
      },
    });

    if (user.email) {
      sendCustomerNotificationEmail({
        email: user.email,
        customerName: user.name,
        title: 'Order Received - Awaiting Confirmation',
        message: customerNotifMsg,
        orderId: customOrderId,
      }).catch((err) => console.error('Failed to send initiated email to customer:', err));
    }

    // 2. Query Scoped & Workplace-Assigned Admins
    const eligibleAdminsRaw = await prisma.user.findMany({
      where: {
        OR: [
          { role: 'superadmin' },
          {
            role: 'admin',
            adminApproved: true,
            workplaces: { some: { id: activeCompanyAddress.id } },
          },
        ],
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        scopes: true,
      },
    });

    const eligibleAdmins = eligibleAdminsRaw.filter((a) => {
      if (a.role === 'superadmin') return true;
      return hasRequiredScopes(a.role, a.scopes, ['orders:read']);
    });

    const adminAlertTitle = containsSpecialOrder
      ? '🚨 [RED ALERT] Special Order Pending Review'
      : 'New Order Received';
    const adminAlertMsg = containsSpecialOrder
      ? `Order #${customOrderId} contains special items requiring manual review and price confirmation.`
      : `Order #${customOrderId} is awaiting confirmation.`;

    // Database alerts
    if (eligibleAdmins.length > 0) {
      await prisma.notification.createMany({
        data: eligibleAdmins.map((a) => ({
          userId: a.id,
          title: adminAlertTitle,
          message: adminAlertMsg,
          type: containsSpecialOrder ? 'special_order' : 'new_order',
          orderId: customOrderId,
        })),
      });
    }

    await prisma.companyNotification.create({
      data: {
        title: adminAlertTitle,
        message: adminAlertMsg,
        type: containsSpecialOrder ? 'special_order' : 'new_order',
        orderId: customOrderId,
        companyAddressId: activeCompanyAddress.id,
      },
    });

    // 3. Dispatch Emails to Admins (with Red Alert if containsSpecialOrder is true)
    const formattedAmount = netamount != null ? `${currency.code} ${netamount.toFixed(2)}` : 'Pending Review';

    Promise.allSettled(
      eligibleAdmins.map((admin) =>
        sendAdminOrderEventEmail({
          recipientEmail: admin.email,
          adminName: admin.name,
          orderId: customOrderId,
          eventType: 'INITIATED',
          isSpecialOrder: containsSpecialOrder,
          formattedAmount,
          customerName: user.name,
          customerEmail: user.email,
          facilityAddress: activeCompanyAddress.address,
        })
      )
    ).catch((err) => console.error('Failed dispatching admin intake emails:', err));

    const returnedGroups = createdGroupsPayload.map((g) => ({
      groupId: g.id,
      deliveryMode: g.deliveryMode,
      processingRuleName: g.processingRuleName,
      pickdeliverycode: g.pickdeliverycode,
      items: g.subOrders.map((s: any) => ({
        name: s.name,
        quantity: s.quantity,
      })),
    }));

    return NextResponse.json(
      {
        message: 'Order created successfully',
        orderId: customOrderId,
        deliveryGroups: returnedGroups,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Order creation error:', error);
    return NextResponse.json({ message: 'Internal Server Error processing order structure' }, { status: 500 });
  }
}