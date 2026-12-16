// app/api/notification/admin/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';

// app/api/notification/admin/[id]/route.ts
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCheck = await validateRouteAuth({
    requiredScopes: ['notifications:read'],
  });
  if (authCheck.error) return authCheck.error;

  const { role, workplaceIds } = authCheck.user!;
  const { id: notificationId } = await params;

  try {
    const notification = await prisma.companyNotification.findUnique({
      where: { id: notificationId },
    });

    if (!notification) {
      return NextResponse.json({ message: 'Notification not found' }, { status: 404 });
    }

    if (
      role === 'admin' &&
      (!notification.companyAddressId ||
        !workplaceIds.includes(notification.companyAddressId))
    ) {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }

    await prisma.companyNotification.update({
      where: { id: notificationId },
      data: { read: true },
    });

    return NextResponse.json({ message: 'Notification marked as read' });
  } catch (error) {
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}