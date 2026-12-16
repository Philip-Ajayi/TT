// app/api/dashboard/overview/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';

export async function GET(req: Request) {
  const authCheck = await validateRouteAuth({
    requiredScopes: ['analytics:read'],
  });
  if (authCheck.error) return authCheck.error;

  const { role, workplaceIds } = authCheck.user!;

  if (role === 'admin' && workplaceIds.length === 0) {
    return NextResponse.json({
      uniqueUsers: 0,
      revenueByCurrency: {},
      notReceivedOrders: 0,
      readyOrders: 0,
      notReceivedOrConfirmedOrders: 0,
      totalOrders: 0,
      expenditureByCurrency: {},
    });
  }

  const { searchParams } = new URL(req.url);
  const startDate = searchParams.get('startDate');
  const endDate = searchParams.get('endDate');

  const dateFilter: any = {};
  if (startDate) dateFilter.gte = new Date(startDate);
  if (endDate) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    dateFilter.lte = end;
  }

  const workplaceFilter =
    role === 'admin' ? { companyAddressId: { in: workplaceIds } } : {};

  try {
    const [
      uniqueUsers,
      revenueByCurrency,
      notReceivedOrders,
      readyOrders,
      notReceivedOrConfirmedOrders,
      totalOrders,
      expenditureByCurrency,
    ] = await Promise.all([
      prisma.order
        .groupBy({
          by: ['userId'],
          where: { ...workplaceFilter, createdAt: dateFilter },
        })
        .then((groups) => groups.length),

      prisma.order
        .groupBy({
          by: ['currencyCode'],
          where: {
            ...workplaceFilter,
            paymentDate: {
              not: null,
              ...(Object.keys(dateFilter).length ? dateFilter : {}),
            },
          },
          _sum: { netamount: true },
        })
        .then((groups) =>
          groups.reduce((acc, curr) => {
            acc[curr.currencyCode] = curr._sum.netamount?.toNumber() ?? 0;
            return acc;
          }, {} as Record<string, number>)
        ),

      prisma.order.count({
        where: {
          ...workplaceFilter,
          status: { not: 'Received' },
          createdAt: dateFilter,
        },
      }),

      prisma.order.count({
        where: {
          ...workplaceFilter,
          status: { in: ['Processed', 'Delivered'] },
          createdAt: dateFilter,
        },
      }),

      prisma.order.count({
        where: {
          ...workplaceFilter,
          status: { notIn: ['Received', 'Confirmed'] },
          createdAt: dateFilter,
        },
      }),

      prisma.order.count({
        where: { ...workplaceFilter, createdAt: dateFilter },
      }),

      prisma.expense
        .groupBy({
          by: ['currencyCode'],
          where: { ...workplaceFilter, createdAt: dateFilter },
          _sum: { Amount: true },
        })
        .then((groups) =>
          groups.reduce((acc, curr) => {
            acc[curr.currencyCode] = curr._sum.Amount?.toNumber() ?? 0;
            return acc;
          }, {} as Record<string, number>)
        ),
    ]);

    return NextResponse.json({
      uniqueUsers,
      revenueByCurrency,
      notReceivedOrders,
      readyOrders,
      notReceivedOrConfirmedOrders,
      totalOrders,
      expenditureByCurrency,
    });
  } catch (error) {
    console.error('Dashboard overview error:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}