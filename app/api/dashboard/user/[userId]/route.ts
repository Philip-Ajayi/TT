// app/api/dashboard/user/[userId]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const authCheck = await validateRouteAuth({
    requiredScopes: ['analytics:read'],
  });
  if (authCheck.error) return authCheck.error;

  const { role, workplaceIds } = authCheck.user!;
  const { userId } = await params;

  const { searchParams } = new URL(req.url);
  const workplaceIdParam = searchParams.get('workplaceId');
  const startDate = searchParams.get('startDate');
  const endDate = searchParams.get('endDate');
  const spotDate = searchParams.get('date');

  let targetWorkplaceIds: string[] = [];
  if (role === 'superadmin') {
    if (workplaceIdParam) targetWorkplaceIds = [workplaceIdParam];
  } else {
    if (workplaceIds.length === 0) {
      return NextResponse.json({
        userId,
        totalOrders: 0,
        revenueByCurrency: {},
        pipeline: {},
      });
    }
    if (workplaceIdParam) {
      if (!workplaceIds.includes(workplaceIdParam)) {
        return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
      }
      targetWorkplaceIds = [workplaceIdParam];
    } else {
      targetWorkplaceIds = workplaceIds;
    }
  }

  const workplaceFilter =
    targetWorkplaceIds.length > 0
      ? { companyAddressId: { in: targetWorkplaceIds } }
      : {};

  const dateFilter: any = {};
  if (spotDate) {
    const start = new Date(spotDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(spotDate);
    end.setHours(23, 59, 59, 999);
    dateFilter.gte = start;
    dateFilter.lte = end;
  } else if (startDate || endDate) {
    if (startDate) dateFilter.gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      dateFilter.lte = end;
    }
  } else {
    const now = new Date();
    dateFilter.gte = new Date(now.getFullYear(), now.getMonth(), 1);
    dateFilter.lte = now;
  }

  try {
    const [
      totalOrders,
      revenueGroups,
      canceledOrders,
      deliveredOrders,
      processingOrders,
      processedOrders,
      paidOrders,
    ] = await Promise.all([
      prisma.order.count({
        where: { userId, ...workplaceFilter, createdAt: dateFilter },
      }),
      prisma.order.groupBy({
        by: ['currencyCode'],
        where: {
          userId,
          ...workplaceFilter,
          status: { in: ['Paid', 'Processing', 'Processed', 'Delivered'] },
          createdAt: dateFilter,
        },
        _sum: { netamount: true },
      }),
      prisma.order.findMany({
        where: { userId, ...workplaceFilter, status: 'Canceled', createdAt: dateFilter },
        select: { id: true },
      }),
      prisma.order.findMany({
        where: { userId, ...workplaceFilter, status: 'Delivered', createdAt: dateFilter },
        select: { id: true },
      }),
      prisma.order.findMany({
        where: { userId, ...workplaceFilter, status: 'Processing', createdAt: dateFilter },
        select: { id: true },
      }),
      prisma.order.findMany({
        where: { userId, ...workplaceFilter, status: 'Processed', createdAt: dateFilter },
        select: { id: true },
      }),
      prisma.order.findMany({
        where: { userId, ...workplaceFilter, status: 'Paid', createdAt: dateFilter },
        select: { id: true },
      }),
    ]);

    const revenueByCurrency: Record<string, number> = {};
    for (const r of revenueGroups) {
      revenueByCurrency[r.currencyCode] = r._sum.netamount?.toNumber() ?? 0;
    }

    return NextResponse.json({
      userId,
      totalOrders,
      revenueByCurrency,
      pipeline: {
        canceled: { count: canceledOrders.length, orderIds: canceledOrders.map((o) => o.id) },
        stuckAtPaid: { count: paidOrders.length, orderIds: paidOrders.map((o) => o.id) },
        processing: { count: processingOrders.length, orderIds: processingOrders.map((o) => o.id) },
        processed: { count: processedOrders.length, orderIds: processedOrders.map((o) => o.id) },
        delivered: { count: deliveredOrders.length, orderIds: deliveredOrders.map((o) => o.id) },
      },
    });
  } catch (error) {
    console.error('User analytics detail error:', error);
    return NextResponse.json(
      { message: 'Internal Server Error' },
      { status: 500 }
    );
  }
}