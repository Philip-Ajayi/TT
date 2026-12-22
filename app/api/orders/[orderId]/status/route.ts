// app/api/orders/[orderId]/status/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';
import { sendCustomerNotificationEmail } from '@/lib/email';

const PROGRESSION_PIPELINE = ['Processing', 'Processed', 'Delivered'] as const;
const SUB_ORDER_PIPELINE = ['Processing', 'Processed'] as const; // Suborder stops at Processed

const NON_HIERARCHICAL_ORDER_STATUSES = ['Confirmed', 'Canceled'] as const;

const STATUS_RANKS: Record<string, number> = {
  Processing: 1,
  Processed: 2,
  Delivered: 3,
};

function resolveLowestRank(statuses: (string | null)[]): 'Processing' | 'Processed' | 'Delivered' {
  if (statuses.length === 0) return 'Processing';

  let lowestIdx = PROGRESSION_PIPELINE.length - 1;

  for (const s of statuses) {
    if (!s) return 'Processing';
    const idx = PROGRESSION_PIPELINE.indexOf(s as any);
    if (idx === -1) return 'Processing';
    if (idx < lowestIdx) lowestIdx = idx;
  }

  return PROGRESSION_PIPELINE[lowestIdx];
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
  return 'RET-' + Math.random().toString(36).substring(2, 8).toUpperCase();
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
        user: { select: { id: true, name: true, email: true } },
        deliveryGroups: {
          include: { subOrders: true },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ message: 'Order not found' }, { status: 404 });
    }

    if (
      adminUser.role === 'admin' &&
      (!order.companyAddressId || !adminUser.workplaceIds.includes(order.companyAddressId))
    ) {
      return NextResponse.json(
        { message: 'Forbidden: Order is outside your assigned workplace' },
        { status: 403 }
      );
    }

    let customerNotifTitle = 'Order Status Update';
    let customerNotifMsg = '';

    // Audit log variables to be populated within each specific target case
    let logAction = 'STATUS_UPDATE';
    let logTargetId: string = orderId;
    let logDetails = '';

    await prisma.$transaction(async (tx) => {
      // ==========================================
      // CASE 1: TARGET IS ORDER
      // ==========================================
      if (targetType === 'order') {
        const oldStatus = order.status;
        let newOrderStatus: string;

        if (explicitStatus && NON_HIERARCHICAL_ORDER_STATUSES.includes(explicitStatus as any)) {
          newOrderStatus = explicitStatus;
        } else if (explicitStatus) {
          if (!PROGRESSION_PIPELINE.includes(explicitStatus as any)) {
            throw new Error(`Invalid status "${explicitStatus}" for order`);
          }
          newOrderStatus = explicitStatus;
        } else if (direction) {
          newOrderStatus = getNextLinearStatus(order.status, PROGRESSION_PIPELINE, direction);
        } else {
          throw new Error('Either direction or explicitStatus must be provided');
        }

        // Rule: If order has NO return address on any delivery group, it cannot go to Delivered (stops at Processed)
        const orderHasReturn = order.deliveryGroups.some(
          (g) => g.deliveryMode === 'return' || g.deliveryMode === 'both' || g.returnLocation != null || g.returnAddressId != null
        );
        if (newOrderStatus === 'Delivered' && !orderHasReturn) {
          newOrderStatus = 'Processed';
        }

        await tx.order.update({
          where: { id: orderId },
          data: { status: newOrderStatus },
        });

        // Sync delivery groups and suborders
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
          for (const dg of order.deliveryGroups) {
            const hasDgReturn = dg.deliveryMode === 'return' || dg.deliveryMode === 'both' || dg.returnLocation != null || dg.returnAddressId != null;
            const dgTargetStatus = (newOrderStatus === 'Delivered' && !hasDgReturn) ? 'Processed' : newOrderStatus;

            await tx.deliveryGroup.update({
              where: { id: dg.id },
              data: { status: dgTargetStatus },
            });

            // Suborder NEVER has Delivered; caps at Processed
            const subTargetStatus = newOrderStatus === 'Delivered' ? 'Processed' : newOrderStatus;
            await tx.subOrder.updateMany({
              where: { deliveryGroupId: dg.id },
              data: { status: subTargetStatus },
            });
          }
        }

        // Return code generation / cleanup
        const groups = await tx.deliveryGroup.findMany({ where: { orderId } });
        for (const dg of groups) {
          const isReady = dg.status === 'Processed' || dg.status === 'Delivered';
          if (isReady && !dg.returndeliverycode) {
            await tx.deliveryGroup.update({
              where: { id: dg.id },
              data: { returndeliverycode: generateReturnCode() },
            });
          } else if (!isReady && dg.returndeliverycode) {
            await tx.deliveryGroup.update({
              where: { id: dg.id },
              data: { returndeliverycode: null },
            });
          }
        }

        // Format Notification Message
        const allItemNames = order.deliveryGroups
          .flatMap((g) => g.subOrders)
          .map((so) => `${so.quantity}x ${so.subOrderName}`)
          .join(', ');

        const latestGroups = await tx.deliveryGroup.findMany({ where: { orderId } });
        const allCodes = Array.from(new Set(latestGroups.map((g) => g.returndeliverycode).filter(Boolean)));
        const codesStr = allCodes.length > 0 ? allCodes.join(', ') : 'N/A';

        const isBackward =
          (direction === 'prev') ||
          (STATUS_RANKS[oldStatus] && STATUS_RANKS[newOrderStatus] && STATUS_RANKS[newOrderStatus] < STATUS_RANKS[oldStatus]);

        if (newOrderStatus === 'Canceled') {
          customerNotifTitle = 'Order Canceled';
          customerNotifMsg = `Your order #${orderId} (${allItemNames}) has been canceled.`;
        } else if (isBackward) {
          customerNotifTitle = 'Status Correction Notice';
          customerNotifMsg = `Correction: We would like to correct the status of your order #${orderId} (${allItemNames}). The status has been revised back to "${newOrderStatus}".`;
        } else if (newOrderStatus === 'Delivered') {
          customerNotifTitle = 'Order Delivered';
          customerNotifMsg = `Your order #${orderId} (${allItemNames}) is out for delivery / delivered. Delivery confirmation code: [${codesStr}].`;
        } else if (newOrderStatus === 'Processed') {
          if (!orderHasReturn) {
            customerNotifTitle = 'Order Ready for Pickup';
            customerNotifMsg = `Your order #${orderId} (${allItemNames}) has been processed and is ready for pickup at our facility! Please present your Access Code [${codesStr}] at the pickup desk.`;
          } else {
            customerNotifTitle = 'Order Processed';
            customerNotifMsg = `Your order #${orderId} (${allItemNames}) has been processed and is being prepared for return dispatch. Return Code: [${codesStr}].`;
          }
        } else {
          customerNotifTitle = 'Order Processing';
          customerNotifMsg = `Your order #${orderId} (${allItemNames}) is currently being processed by our team.`;
        }

        // Audit Log Data for Order Update
        logTargetId = orderId;
        if (newOrderStatus === 'Confirmed') {
          logAction = 'ORDER_CONFIRMED';
          logDetails = `Order #${orderId} confirmed and locked for payment by ${adminUser.name || 'Admin'}. Status changed from "${oldStatus}" to "Confirmed".`;
        } else if (newOrderStatus === 'Canceled') {
          logAction = 'ORDER_CANCELED';
          logDetails = `Order #${orderId} was canceled by ${adminUser.name || 'Admin'}. Status changed from "${oldStatus}" to "Canceled".`;
        } else {
          logAction = 'ORDER_STATUS_UPDATE';
          logDetails = `Order #${orderId} status changed from "${oldStatus}" to "${newOrderStatus}" by ${adminUser.name || 'Admin'} (direction: ${direction || 'explicit'}). Sub-orders & Delivery Groups synchronized. Return Codes: [${codesStr}].`;
        }
      }

      // ==========================================
      // CASE 2: TARGET IS DELIVERY GROUP
      // ==========================================
      if (targetType === 'deliveryGroup') {
        const group = await tx.deliveryGroup.findFirst({
          where: { id: targetId, orderId },
          include: { subOrders: true },
        });
        if (!group) throw new Error('DeliveryGroup not found on this order');

        const oldGroupStatus = group.status;
        let newGroupStatus: string;

        const hasReturn = group.deliveryMode === 'return' || group.deliveryMode === 'both' || group.returnLocation != null || group.returnAddressId != null;

        if (explicitStatus) {
          if (!PROGRESSION_PIPELINE.includes(explicitStatus as any)) {
            throw new Error(`Invalid status "${explicitStatus}" for deliveryGroup`);
          }
          newGroupStatus = explicitStatus;
        } else if (direction) {
          newGroupStatus = getNextLinearStatus(group.status, PROGRESSION_PIPELINE, direction);
        } else {
          throw new Error('Either direction or explicitStatus must be provided');
        }

        // DeliveryGroup without return address stops at Processed
        if (newGroupStatus === 'Delivered' && !hasReturn) {
          newGroupStatus = 'Processed';
        }

        await tx.deliveryGroup.update({
          where: { id: targetId },
          data: { status: newGroupStatus },
        });

        // Suborders cap at Processed
        const subStatus = newGroupStatus === 'Delivered' ? 'Processed' : newGroupStatus;
        await tx.subOrder.updateMany({
          where: { deliveryGroupId: targetId },
          data: { status: subStatus },
        });

        // Update return / access code
        let groupCode = group.returndeliverycode;
        const isReady = newGroupStatus === 'Processed' || newGroupStatus === 'Delivered';
        if (isReady && !groupCode) {
          groupCode = generateReturnCode();
          await tx.deliveryGroup.update({
            where: { id: targetId },
            data: { returndeliverycode: groupCode },
          });
        } else if (!isReady && groupCode) {
          await tx.deliveryGroup.update({
            where: { id: targetId },
            data: { returndeliverycode: null },
          });
          groupCode = null;
        }

        // Order inherits lowest rank among all groups
        const allGroups = await tx.deliveryGroup.findMany({ where: { orderId } });
        const allGroupStatuses = allGroups.map((g) => (g.id === targetId ? newGroupStatus : g.status));
        const inheritedOrderStatus = resolveLowestRank(allGroupStatuses);

        await tx.order.update({
          where: { id: orderId },
          data: { status: inheritedOrderStatus },
        });

        const groupItemNames = group.subOrders.map((so) => `${so.quantity}x ${so.subOrderName}`).join(', ');
        const isBackward =
          (direction === 'prev') ||
          (STATUS_RANKS[oldGroupStatus || ''] && STATUS_RANKS[newGroupStatus] && STATUS_RANKS[newGroupStatus] < STATUS_RANKS[oldGroupStatus || '']);

        if (isBackward) {
          customerNotifTitle = 'Status Correction Notice';
          customerNotifMsg = `Correction: We would like to correct the status for (${groupItemNames}) in Delivery Group #${group.groupNumber}. It has been revised back to "${newGroupStatus}".`;
        } else if (newGroupStatus === 'Delivered') {
          customerNotifTitle = 'Package Delivered';
          customerNotifMsg = `Delivery Group #${group.groupNumber} (${groupItemNames}) has been delivered. Code: [${groupCode || 'N/A'}].`;
        } else if (newGroupStatus === 'Processed') {
          if (!hasReturn) {
            customerNotifTitle = 'Items Ready for Pickup';
            customerNotifMsg = `Delivery Group #${group.groupNumber} (${groupItemNames}) is processed and ready for pickup at our facility. Use your Access Code [${groupCode || 'N/A'}] at the counter.`;
          } else {
            customerNotifTitle = 'Items Processed';
            customerNotifMsg = `Delivery Group #${group.groupNumber} (${groupItemNames}) has been processed. Return delivery code: [${groupCode || 'N/A'}].`;
          }
        } else {
          customerNotifTitle = 'Package Processing';
          customerNotifMsg = `Delivery Group #${group.groupNumber} (${groupItemNames}) is currently being processed.`;
        }

        // Audit Log Data for Delivery Group Update
        logAction = 'DELIVERY_GROUP_STATUS_UPDATE';
        logTargetId = group.id;
        logDetails = `Delivery Group #${group.groupNumber} (${group.id}) status changed from "${oldGroupStatus || 'None'}" to "${newGroupStatus}" by ${adminUser.name || 'Admin'}. Sub-orders updated to "${subStatus}". Order inherited status: "${inheritedOrderStatus}".${groupCode ? ` Return code generated: [${groupCode}].` : ''}`;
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

        const oldSubStatus = subOrder.status;
        let newSubStatus: string;

        // SubOrders ONLY use SUB_ORDER_PIPELINE ('Processing', 'Processed')
        if (explicitStatus) {
          if (!SUB_ORDER_PIPELINE.includes(explicitStatus as any)) {
            throw new Error(`Invalid status "${explicitStatus}" for subOrder. Suborders cannot be set to Delivered directly.`);
          }
          newSubStatus = explicitStatus;
        } else if (direction) {
          newSubStatus = getNextLinearStatus(subOrder.status, SUB_ORDER_PIPELINE, direction);
        } else {
          throw new Error('Either direction or explicitStatus must be provided');
        }

        await tx.subOrder.update({
          where: { id: targetId },
          data: { status: newSubStatus },
        });

        // Delivery group inherits lowest rank among its suborders
        const siblingSubOrders = await tx.subOrder.findMany({
          where: { deliveryGroupId: subOrder.deliveryGroupId },
        });
        const siblingStatuses = siblingSubOrders.map((s) => (s.id === targetId ? newSubStatus : s.status));
        const inheritedGroupStatus = resolveLowestRank(siblingStatuses);

        await tx.deliveryGroup.update({
          where: { id: subOrder.deliveryGroupId },
          data: { status: inheritedGroupStatus },
        });

        // Order inherits lowest rank
        const allGroups = await tx.deliveryGroup.findMany({ where: { orderId } });
        const allGroupStatuses = allGroups.map((g) => (g.id === subOrder.deliveryGroupId ? inheritedGroupStatus : g.status));
        const inheritedOrderStatus = resolveLowestRank(allGroupStatuses);

        await tx.order.update({
          where: { id: orderId },
          data: { status: inheritedOrderStatus },
        });

        const isBackward =
          (direction === 'prev') ||
          (STATUS_RANKS[oldSubStatus || ''] && STATUS_RANKS[newSubStatus] && STATUS_RANKS[newSubStatus] < STATUS_RANKS[oldSubStatus || '']);

        if (isBackward) {
          customerNotifTitle = 'Item Status Correction';
          customerNotifMsg = `Correction: We would like to correct the status for "${subOrder.subOrderName}". It has been revised back to "${newSubStatus}".`;
        } else {
          customerNotifTitle = 'Item Status Update';
          customerNotifMsg = `Your item "${subOrder.subOrderName}" has been updated to "${newSubStatus}".`;
        }

        // Audit Log Data for SubOrder Update
        logAction = 'SUBORDER_STATUS_UPDATE';
        logTargetId = subOrder.id;
        logDetails = `Sub-order "${subOrder.subOrderName}" (${subOrder.id}) status changed from "${oldSubStatus || 'None'}" to "${newSubStatus}" by ${adminUser.name || 'Admin'}. Group #${subOrder.deliveryGroup.groupNumber} resolved to "${inheritedGroupStatus}", Order resolved to "${inheritedOrderStatus}".`;
      }

      // ==========================================
      // PERSIST AUDIT LOG ENTRY
      // ==========================================
      await tx.adminLog.create({
        data: {
          adminId: adminUser.id,
          adminName: adminUser.name || 'Admin',
          orderId,
          targetId: logTargetId,
          action: logAction,
          details: logDetails,
        },
      });

      // Customer In-App Notification Record
      await tx.notification.create({
        data: {
          userId: order.userId,
          orderId: order.id,
          title: customerNotifTitle,
          message: customerNotifMsg,
          type: 'ORDER_STATUS_UPDATE',
        },
      });
    });

    // Send customer email asynchronously
    if (order.user?.email && customerNotifMsg) {
      sendCustomerNotificationEmail({
        email: order.user.email,
        customerName: order.user.name,
        title: customerNotifTitle,
        message: customerNotifMsg,
        orderId: order.id,
      }).catch((err) => console.error('Status customer email delivery failed:', err));
    }

    return NextResponse.json({ message: 'Status updated successfully' });
  } catch (error: any) {
    console.error('Status patch error:', error);
    return NextResponse.json({ message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}