// app/api/orders/[orderId]/status/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';

// Linear status progression accessible by step directions ('next' / 'prev')
const PROGRESSION_PIPELINE = [
  'Processing',
  'Processed',
  'Delivered',
] as const;

// Allowed sub-statuses on subOrders and deliveryGroups
const SUB_STATUS_HIERARCHY = [
  'Processing',
  'Processed',
  'Delivered',
] as const;

type SubStatus = (typeof SUB_STATUS_HIERARCHY)[number];

// Standalone order-level statuses that bypass the linear hierarchy
const NON_HIERARCHICAL_ORDER_STATUSES = ['Confirmed', 'Canceled'] as const;

// Resolves lowest rank among sibling/group statuses:
// If any status is null/blank, it returns 'Processing'.
// Otherwise, it returns the lowest in Processing -> Processed -> Delivered.
function resolveLowestRank(statuses: (string | null)[]): SubStatus {
  if (statuses.length === 0) return 'Processing';

  let lowestIdx = SUB_STATUS_HIERARCHY.length - 1;

  for (const s of statuses) {
    if (!s) {
      // Blank status forces fallback to Processing
      return 'Processing';
    }
    const idx = SUB_STATUS_HIERARCHY.indexOf(s as SubStatus);
    if (idx === -1) {
      return 'Processing';
    }
    if (idx < lowestIdx) {
      lowestIdx = idx;
    }
  }

  return SUB_STATUS_HIERARCHY[lowestIdx];
}

function getNextLinearStatus(
  current: string | null,
  list: readonly string[],
  direction: 'next' | 'prev'
): string {
  const currentIndex = current ? list.indexOf(current) : 0;
  if (currentIndex === -1) return list[0];

  if (direction === 'next') {
    return list[Math.min(currentIndex + 1, list.length - 1)];
  } else {
    return list[Math.max(currentIndex - 1, 0)];
  }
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

    // 1. FORBIDDEN CHECK: Admins cannot manually set status to Initiated or Paid
    const FORBIDDEN_ADMIN_STATUSES = ['Initiated', 'Paid'];
    if (explicitStatus && FORBIDDEN_ADMIN_STATUSES.includes(explicitStatus)) {
      return NextResponse.json(
        { message: `Forbidden: Setting status to "${explicitStatus}" is not permitted on this route.` },
        { status: 403 }
      );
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

    // 2. Workplace check for non-superadmins
    if (
      adminUser.role === 'admin' &&
      (!order.companyAddressId || !adminUser.workplaceIds.includes(order.companyAddressId))
    ) {
      return NextResponse.json(
        { message: 'Forbidden: Order is outside your assigned workplace' },
        { status: 403 }
      );
    }

    await prisma.$transaction(async (tx) => {
      // ==========================================
      // CASE 1: TARGET IS ORDER
      // ==========================================
      if (targetType === 'order') {
        let newOrderStatus: string;

        // A. Non-hierarchical statuses: Confirmed & Canceled
        if (
          explicitStatus &&
          NON_HIERARCHICAL_ORDER_STATUSES.includes(explicitStatus as any)
        ) {
          newOrderStatus = explicitStatus;
        } else if (explicitStatus) {
          // B. Explicit linear progression status
          if (!PROGRESSION_PIPELINE.includes(explicitStatus as any)) {
            throw new Error(`Invalid status "${explicitStatus}" for order`);
          }
          newOrderStatus = explicitStatus;
        } else if (direction) {
          // C. Stepping next / prev along Processing -> Processed -> Delivered
          newOrderStatus = getNextLinearStatus(
            order.status,
            PROGRESSION_PIPELINE,
            direction
          );
        } else {
          throw new Error('Either direction or explicitStatus must be provided');
        }

        // Update the order record
        await tx.order.update({
          where: { id: orderId },
          data: { status: newOrderStatus },
        });

        // If Confirmed or Canceled: Clear status and codes on delivery groups and suborders
        if (NON_HIERARCHICAL_ORDER_STATUSES.includes(newOrderStatus as any)) {
          for (const dg of order.deliveryGroups) {
            await tx.deliveryGroup.update({
              where: { id: dg.id },
              data: { status: null, returndeliverycode: null },
            });
            await tx.subOrder.updateMany({
              where: { deliveryGroupId: dg.id },
              data: { status: null },
            });
          }
        } else if (PROGRESSION_PIPELINE.includes(newOrderStatus as any)) {
          // If changed to Processing, Processed, or Delivered:
          // All groups and suborders copy the new order status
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

      // ==========================================
      // CASE 2: TARGET IS DELIVERY GROUP
      // ==========================================
      if (targetType === 'deliveryGroup') {
        const group = await tx.deliveryGroup.findFirst({
          where: { id: targetId, orderId },
        });
        if (!group) throw new Error('DeliveryGroup not found on this order');

        let newGroupStatus: SubStatus;

        if (explicitStatus) {
          if (!SUB_STATUS_HIERARCHY.includes(explicitStatus as any)) {
            throw new Error(`Invalid sub-status "${explicitStatus}" for deliveryGroup`);
          }
          newGroupStatus = explicitStatus as SubStatus;
        } else if (direction) {
          newGroupStatus = getNextLinearStatus(
            group.status,
            SUB_STATUS_HIERARCHY,
            direction
          ) as SubStatus;
        } else {
          throw new Error('Either direction or explicitStatus must be provided');
        }

        // 1. Group gets updated
        await tx.deliveryGroup.update({
          where: { id: targetId },
          data: { status: newGroupStatus },
        });

        // 2. All suborders under this delivery group copy the same status
        await tx.subOrder.updateMany({
          where: { deliveryGroupId: targetId },
          data: { status: newGroupStatus },
        });

        // 3. Order inherits the lowest rank among all delivery groups in this order
        const allGroups = await tx.deliveryGroup.findMany({ where: { orderId } });
        const allGroupStatuses = allGroups.map((g) =>
          g.id === targetId ? newGroupStatus : g.status
        );
        const inheritedOrderStatus = resolveLowestRank(allGroupStatuses);

        await tx.order.update({
          where: { id: orderId },
          data: { status: inheritedOrderStatus },
        });
      }

      // ==========================================
      // CASE 3: TARGET IS SUBORDER
      // ==========================================
      if (targetType === 'subOrder') {
        const subOrder = await tx.subOrder.findFirst({
          where: { id: targetId, deliveryGroup: { orderId } },
          include: { deliveryGroup: true },
        });
        if (!subOrder) throw new Error('SubOrder not found on this order');

        let newSubStatus: SubStatus;

        if (explicitStatus) {
          if (!SUB_STATUS_HIERARCHY.includes(explicitStatus as any)) {
            throw new Error(`Invalid sub-status "${explicitStatus}" for subOrder`);
          }
          newSubStatus = explicitStatus as SubStatus;
        } else if (direction) {
          newSubStatus = getNextLinearStatus(
            subOrder.status,
            SUB_STATUS_HIERARCHY,
            direction
          ) as SubStatus;
        } else {
          throw new Error('Either direction or explicitStatus must be provided');
        }

        // 1. Update this suborder
        await tx.subOrder.update({
          where: { id: targetId },
          data: { status: newSubStatus },
        });

        // 2. Parent Delivery Group inherits lowest rank among its sibling suborders
        const siblingSubOrders = await tx.subOrder.findMany({
          where: { deliveryGroupId: subOrder.deliveryGroupId },
        });
        const siblingStatuses = siblingSubOrders.map((s) =>
          s.id === targetId ? newSubStatus : s.status
        );
        const inheritedGroupStatus = resolveLowestRank(siblingStatuses);

        await tx.deliveryGroup.update({
          where: { id: subOrder.deliveryGroupId },
          data: { status: inheritedGroupStatus },
        });

        // 3. Order inherits lowest rank among all delivery groups
        const allGroups = await tx.deliveryGroup.findMany({ where: { orderId } });
        const allGroupStatuses = allGroups.map((g) =>
          g.id === subOrder.deliveryGroupId ? inheritedGroupStatus : g.status
        );
        const inheritedOrderStatus = resolveLowestRank(allGroupStatuses);

        await tx.order.update({
          where: { id: orderId },
          data: { status: inheritedOrderStatus },
        });
      }

      // ==========================================
      // RETURN CODE MANAGEMENT
      // ==========================================
      // Generate return code only if ready for return (Processed or Delivered);
      // Nullify if reverted, Canceled, or Confirmed.
      const refreshedGroups = await tx.deliveryGroup.findMany({ where: { orderId } });
      for (const dg of refreshedGroups) {
        if (dg.returnLocation || dg.returnAddressId) {
          const isReturnReady = dg.status === 'Processed' || dg.status === 'Delivered';

          if (isReturnReady && !dg.returndeliverycode) {
            await tx.deliveryGroup.update({
              where: { id: dg.id },
              data: { returndeliverycode: generateReturnCode() },
            });
          } else if (!isReturnReady && dg.returndeliverycode) {
            await tx.deliveryGroup.update({
              where: { id: dg.id },
              data: { returndeliverycode: null },
            });
          }
        }
      }

      // Audit Log & Notification
      await tx.adminLog.create({
        data: {
          adminId: adminUser.id,
          adminName: adminUser.name || 'Admin',
          orderId,
          action: 'STATUS_UPDATE',
          details: `Updated [${targetType}:${targetId || orderId}] with [direction=${direction || 'none'}, explicitStatus=${explicitStatus || 'none'}]`,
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
    console.error('Status patch error:', error);
    return NextResponse.json(
      { message: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}