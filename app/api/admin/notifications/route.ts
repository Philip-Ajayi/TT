// app/api/admin/notifications/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';

export async function GET() {
  const authCheck = await validateRouteAuth();
  if (authCheck.error) return authCheck.error;

  const { id: userId, role, workplaceIds } = authCheck.user!;

  if (role !== 'admin' && role !== 'superadmin') {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }

  try {
    let whereClause: any = {};

    // Workspace scoping: Superadmin sees all; regular admin sees only their workplaces
    if (role === 'admin') {
      if (workplaceIds.length === 0) {
        return NextResponse.json({ notifications: [], unreadCount: 0 });
      }
      whereClause.companyAddressId = { in: workplaceIds };
    }

    const companyNotifications = await prisma.companyNotification.findMany({
      where: whereClause,
      include: {
        companyAddress: { select: { address: true } },
        reads: {
          where: { userId },
          select: { id: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    const formatted = companyNotifications.map((n) => {
      const isReadByCurrentUser = n.reads.length > 0;
      return {
        id: n.id,
        title: n.title,
        message: n.message,
        type: n.type,
        orderId: n.orderId,
        createdAt: n.createdAt,
        facility: n.companyAddress?.address || 'General Facility',
        isRead: isReadByCurrentUser,
      };
    });

    const unreadCount = formatted.filter((n) => !n.isRead).length;

    return NextResponse.json({ notifications: formatted, unreadCount });
  } catch (error) {
    console.error('Fetch company notifications error:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const authCheck = await validateRouteAuth();
  if (authCheck.error) return authCheck.error;

  const { id: userId, role, workplaceIds } = authCheck.user!;

  if (role !== 'admin' && role !== 'superadmin') {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { notificationId, markAll } = body;

    if (markAll) {
      let whereClause: any = {};
      if (role === 'admin') {
        whereClause.companyAddressId = { in: workplaceIds };
      }

      const eligibleNotifications = await prisma.companyNotification.findMany({
        where: whereClause,
        select: { id: true },
      });

      await prisma.$transaction(
        eligibleNotifications.map((n) =>
          prisma.companyNotificationRead.upsert({
            where: {
              userId_companyNotificationId: {
                userId,
                companyNotificationId: n.id,
              },
            },
            create: { userId, companyNotificationId: n.id },
            update: {},
          })
        )
      );

      return NextResponse.json({ message: 'All notifications marked as read' });
    }

    if (notificationId) {
      await prisma.companyNotificationRead.upsert({
        where: {
          userId_companyNotificationId: {
            userId,
            companyNotificationId: notificationId,
          },
        },
        create: { userId, companyNotificationId: notificationId },
        update: {},
      });

      return NextResponse.json({ message: 'Notification marked as read' });
    }

    return NextResponse.json({ message: 'Missing notificationId or markAll' }, { status: 400 });
  } catch (error) {
    console.error('Mark company notification read error:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}