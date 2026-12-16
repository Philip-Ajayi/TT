// app/api/orders/[orderId]/admin-logs/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const authCheck = await validateRouteAuth({
    requiredScopes: ['logs:read'],
  });
  if (authCheck.error) return authCheck.error;

  const { role, workplaceIds } = authCheck.user!;

  try {
    const { orderId } = await params;

    // Verify order exists & check workplace access for admins
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true, companyAddressId: true },
    });

    if (!order) {
      return NextResponse.json({ message: 'Order not found' }, { status: 404 });
    }

    if (
      role === 'admin' &&
      (!order.companyAddressId || !workplaceIds.includes(order.companyAddressId))
    ) {
      return NextResponse.json(
        { message: 'Forbidden: Order is outside your assigned workplace' },
        { status: 403 }
      );
    }

    const logs = await prisma.adminLog.findMany({
      where: { orderId },
      orderBy: { createdAt: 'desc' },
    });

    const adminIds = [...new Set(logs.map((log) => log.adminId).filter(Boolean))];

    const admins = adminIds.length
      ? await prisma.user.findMany({
          where: { id: { in: adminIds } },
          select: {
            id: true,
            name: true,
            workplaces: {
              select: { address: true },
            },
          },
        })
      : [];

    const adminMap = new Map(admins.map((a) => [a.id, a]));

    const formattedLogs = logs.map((log) => {
      const admin = adminMap.get(log.adminId);
      return {
        adminName: admin?.name ?? log.adminName,
        workplace: admin?.workplaces.map((w) => w.address) ?? [],
        action: log.action,
        details: log.details,
        createdAt: log.createdAt,
      };
    });

    return NextResponse.json(formattedLogs);
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { message: 'Internal Server Error' },
      { status: 500 }
    );
  }
}