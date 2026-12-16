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

  if (role === 'admin' && workplaceIds.length === 0) {
    return NextResponse.json({
      userId,
      totalOrders: 0,
      revenueByCurrency: {},
      notReceivedOrders: 0,
      readyOrders: 0,
      notReceivedOrConfirmedOrders: 0,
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
      totalOrders,
      revenueByCurrency,
      notReceivedOrders,
      readyOrders,
      notReceivedOrConfirmedOrders,
    ] = await Promise.all([
      prisma.order.count({
        where: {
          userId,
          ...workplaceFilter,
          createdAt: dateFilter,
        },
      }),

      prisma.order
        .groupBy({
          by: ['currencyCode'],
          where: {
            userId,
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
          userId,
          ...workplaceFilter,
          status: { not: 'Received' },
          createdAt: dateFilter,
        },
      }),

      prisma.order.count({
        where: {
          userId,
          ...workplaceFilter,
          status: { in: ['Processed', 'Delivered'] },
          createdAt: dateFilter,
        },
      }),

      prisma.order.count({
        where: {
          userId,
          ...workplaceFilter,
          status: { notIn: ['Received', 'Confirmed'] },
          createdAt: dateFilter,
        },
      }),
    ]);

    return NextResponse.json({
      userId,
      totalOrders,
      revenueByCurrency,
      notReceivedOrders,
      readyOrders,
      notReceivedOrConfirmedOrders,
    });
  } catch (error) {
    console.error('User dashboard (admin) error:', error);
    return NextResponse.json(
      { message: 'Internal Server Error' },
      { status: 500 }
    );
  }
}