// app/api/orders/[orderId]/status/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';

const ORDER_STATUS_HIERARCHY = [
  'Received',
  'Confirmed',
  'Paid',
  'Processing',
  'Processed',
  'Delivered',
] as const;

const SUB_STATUS_HIERARCHY = [
  'Processing',
  'Processed',
  'Delivered',
] as const;

function getNextStatus(
  current: string | null,
  target: 'order' | 'sub',
  direction?: 'next' | 'prev'
): string {
  const list: readonly string[] =
    target === 'order' ? ORDER_STATUS_HIERARCHY : SUB_STATUS_HIERARCHY;

  if (!current) {
    return list[0];
  }

  const index = list.indexOf(current);
  if (index === -1) return list[0];

  if (direction === 'next') {
    return list[Math.min(index + 1, list.length - 1)];
  } else if (direction === 'prev') {
    return list[Math.max(index - 1, 0)];
  }
  return current;
}

function getLowestSubStatus(statuses: (string | null)[]): string {
  // Treat null or unknown sibling statuses as 'Processing' (index 0)
  // so a group/order cannot advance to 'Processed'/'Delivered' while siblings are unfinished
  let minIndex = SUB_STATUS_HIERARCHY.length - 1;
  for (const s of statuses) {
    const idx = s ? SUB_STATUS_HIERARCHY.indexOf(s as any) : -1;
    const effectiveIdx = idx === -1 ? 0 : idx;
    if (effectiveIdx < minIndex) {
      minIndex = effectiveIdx;
    }
  }
  return SUB_STATUS_HIERARCHY[minIndex];
}

function generateReturnCode(): string {
  return 'RET-' + Math.random().toString(36).substring(2, 9).toUpperCase();
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const authCheck = await validateRouteAuth({
    requiredScopes: ['orders:update_status'],
  });
  if (authCheck.error) return authCheck.error;

  const adminUser = authCheck.user!;
  const { orderId } = await params;

  try {
    const body = await req.json();
    const { targetType, targetId, direction, explicitStatus } = body;

    if (!['order', 'deliveryGroup', 'subOrder'].includes(targetType)) {
      return NextResponse.json({ message: 'Invalid targetType' }, { status: 400 });
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        deliveryGroups: {
          include: { subOrders: true },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ message: 'Order not found' }, { status: 404 });
    }

    // Enforce workplace restriction for admins
    if (
      adminUser.role === 'admin' &&
      (!order.companyAddressId ||
        !adminUser.workplaceIds.includes(order.companyAddressId))
    ) {
      return NextResponse.json(
        { message: 'Forbidden: Order is outside your assigned workplace' },
        { status: 403 }
      );
    }

    // Validate explicitStatus against allowed list if provided
    if (explicitStatus !== undefined) {
      const allowedList: readonly string[] =
        targetType === 'order' ? ORDER_STATUS_HIERARCHY : SUB_STATUS_HIERARCHY;
      if (!allowedList.includes(explicitStatus)) {
        return NextResponse.json(
          { message: `Invalid status "${explicitStatus}" for ${targetType}` },
          { status: 400 }
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      // 1. Direct SubOrder Update (verified to belong to this order)
      if (targetType === 'subOrder') {
        const subOrder = await tx.subOrder.findFirst({
          where: { id: targetId, deliveryGroup: { orderId } },
        });
        if (!subOrder) throw new Error('SubOrder not found on this order');

        const newSubStatus =
          explicitStatus || getNextStatus(subOrder.status, 'sub', direction);

        await tx.subOrder.update({
          where: { id: targetId },
          data: { status: newSubStatus },
        });
      }

      // 2. Direct DeliveryGroup Update (verified to belong to this order)
      if (targetType === 'deliveryGroup') {
        const group = await tx.deliveryGroup.findFirst({
          where: { id: targetId, orderId },
        });
        if (!group) throw new Error('DeliveryGroup not found on this order');

        const newGroupStatus =
          explicitStatus || getNextStatus(group.status, 'sub', direction);

        await tx.deliveryGroup.update({
          where: { id: targetId },
          data: { status: newGroupStatus },
        });

        await tx.subOrder.updateMany({
          where: { deliveryGroupId: targetId },
          data: { status: newGroupStatus },
        });
      }

      // 3. Direct Order Update
      if (targetType === 'order') {
        const newOrderStatus =
          explicitStatus || getNextStatus(order.status, 'order', direction);

        await tx.order.update({
          where: { id: orderId },
          data: {
            status: newOrderStatus,
            // Optional: record paymentDate automatically when marked Paid
            ...(newOrderStatus === 'Paid' && !order.paymentDate
              ? { paymentDate: new Date() }
              : {}),
          },
        });

        if ((SUB_STATUS_HIERARCHY as readonly string[]).includes(newOrderStatus)) {
          for (const dg of order.deliveryGroups) {
            await tx.deliveryGroup.update({
              where: { id: dg.id },
              data: { status: newOrderStatus },
            });
            await tx.subOrder.updateMany({
              where: { deliveryGroupId: dg.id },
              data: { status: newOrderStatus },
            });
          }
        }
      }

      // --- RECALCULATE INHERITED STATUSES ---
      const updatedOrder = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          deliveryGroups: {
            include: { subOrders: true },
          },
        },
      });

      if (!updatedOrder) return;

      // Rule C: Delivery Group inherits lowest status of its suborders
      if (targetType === 'subOrder') {
        for (const dg of updatedOrder.deliveryGroups) {
          const hasStarted = dg.subOrders.some((so) =>
            Boolean(so.status && SUB_STATUS_HIERARCHY.includes(so.status as any))
          );

          if (hasStarted) {
            const lowestSubStatus = getLowestSubStatus(
              dg.subOrders.map((so) => so.status)
            );
            await tx.deliveryGroup.update({
              where: { id: dg.id },
              data: { status: lowestSubStatus },
            });
            dg.status = lowestSubStatus;
          }
        }
      }

      // Rule E: Order inherits lowest status of its delivery groups
      if (targetType !== 'order') {
        const hasAnyGroupStarted = updatedOrder.deliveryGroups.some((dg) =>
          Boolean(dg.status && SUB_STATUS_HIERARCHY.includes(dg.status as any))
        );

        if (hasAnyGroupStarted) {
          const lowestDgStatus = getLowestSubStatus(
            updatedOrder.deliveryGroups.map((dg) => dg.status)
          );
          await tx.order.update({
            where: { id: orderId },
            data: { status: lowestDgStatus },
          });
        }
      }

      // Rule G: Return Delivery Code Generation / Nullification
      // Generate when Processed (ready for return); keep when Delivered; clear if reverted
      const refreshedGroups = await tx.deliveryGroup.findMany({ where: { orderId } });
      for (const dg of refreshedGroups) {
        if (dg.returnLocation || dg.returnAddressId) {
          const isReadyOrDelivered =
            dg.status === 'Processed' || dg.status === 'Delivered';

          if (isReadyOrDelivered && !dg.returndeliverycode) {
            await tx.deliveryGroup.update({
              where: { id: dg.id },
              data: { returndeliverycode: generateReturnCode() },
            });
          } else if (!isReadyOrDelivered && dg.returndeliverycode) {
            await tx.deliveryGroup.update({
              where: { id: dg.id },
              data: { returndeliverycode: null },
            });
          }
        }
      }

      // Rule I: Admin log & Customer Notification
      await tx.adminLog.create({
        data: {
          adminId: adminUser.id,
          adminName: adminUser.name || 'Admin',
          orderId,
          action: 'STATUS_UPDATE',
          details: `Updated status target [${targetType}:${targetId || orderId}] with direction/status [${direction || explicitStatus}]`,
        },
      });

      await tx.notification.create({
        data: {
          userId: order.userId,
          orderId: order.id,
          title: 'Order Status Update',
          message: `Your order status has been updated.`,
          type: 'ORDER_UPDATE',
        },
      });
    });

    return NextResponse.json({ message: 'Status updated successfully' });
  } catch (error: any) {
    console.error(error);
    return NextResponse.json(
      { message: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}