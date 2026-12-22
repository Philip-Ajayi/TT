// app/api/orders/[orderId]/pay/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const authCheck = await validateRouteAuth({ allowCustomer: true });
  if (authCheck.error) return authCheck.error;

  const { id: userId } = authCheck.user!;
  const { orderId } = await params;

  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        deliveryGroups: {
          select: { id: true },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ message: 'Order not found' }, { status: 404 });
    }

    // Only the order owner may pay for their order
    if (order.userId !== userId) {
      return NextResponse.json(
        { message: 'Forbidden: You can only pay for your own orders' },
        { status: 403 }
      );
    }

    // Guard against duplicate payments
    if (order.paymentDate || order.status === 'Paid') {
      return NextResponse.json(
        { message: 'This order has already been paid' },
        { status: 409 }
      );
    }

    // Only Confirmed orders can transition to Paid
    if (order.status !== 'Confirmed') {
      return NextResponse.json(
        {
          message: `Only Confirmed orders can be paid. Current status: "${order.status}".`,
        },
        { status: 400 }
      );
    }

    // Guard against pending/unpriced orders
    if (order.netamount === null || order.totalserviceamount === null) {
      return NextResponse.json(
        { message: 'Order pricing is still pending and cannot be paid yet.' },
        { status: 400 }
      );
    }

    const paidAt = new Date();
    const groupIds = order.deliveryGroups.map((dg) => dg.id);

    const updated = await prisma.$transaction(async (tx) => {
      // Atomic conditional update prevents double-payment race conditions
      const result = await tx.order.updateMany({
        where: {
          id: orderId,
          userId,
          status: 'Confirmed',
          paymentDate: null,
        },
        data: {
          status: 'Paid',
          paymentDate: paidAt,
        },
      });

      if (result.count === 0) {
        return false;
      }

      // Enforce invariant: 'Paid' is strictly an Order-level status.
      // Keep DeliveryGroup and SubOrder statuses null.
      if (groupIds.length > 0) {
        await tx.deliveryGroup.updateMany({
          where: { id: { in: groupIds } },
          data: { status: null, returndeliverycode: null },
        });
        await tx.subOrder.updateMany({
          where: { deliveryGroupId: { in: groupIds } },
          data: { status: null },
        });
      }

      const formattedAmount = `${order.currencyCode} ${Number(order.netamount).toFixed(2)}`;

      // 1. Notify Customer Navbar
      await tx.notification.create({
        data: {
          userId: order.userId,
          orderId: order.id,
          title: 'Payment Successful',
          message: `Payment of ${formattedAmount} for order #${order.id} was received. Processing will begin shortly.`,
          type: 'ORDER_PAID',
        },
      });

      // 2. Notify Facility Hub (appears in admin facility alerts)
      await tx.companyNotification.create({
        data: {
          title: `Order #${order.id} Paid`,
          message: `Order #${order.id} was paid successfully (${formattedAmount}) and is awaiting processing.`,
          type: 'order_paid',
          orderId: order.id,
          companyAddressId: order.companyAddressId,
        },
      });

      // 3. Notify Admin User Navbars
      const admins = await tx.user.findMany({
        where: { role: { in: ['admin', 'superadmin'] } },
        select: { id: true },
      });

      if (admins.length > 0) {
        await tx.notification.createMany({
          data: admins.map((a) => ({
            userId: a.id,
            title: `Payment Received: #${order.id}`,
            message: `Customer paid ${formattedAmount} for order #${order.id}.`,
            type: 'order_paid',
            orderId: order.id,
          })),
        });
      }

      return true;
    });

    if (!updated) {
      return NextResponse.json(
        { message: 'Order was already paid or changed status. Please refresh.' },
        { status: 409 }
      );
    }

    return NextResponse.json({
      message: 'Payment recorded successfully',
      order: {
        id: orderId,
        status: 'Paid',
        paymentDate: paidAt,
      },
    });
  } catch (error) {
    console.error('Order payment error:', error);
    return NextResponse.json(
      { message: 'Internal Server Error' },
      { status: 500 }
    );
  }
}