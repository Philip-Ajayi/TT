// app/api/dashboard/overview/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';

// Revenue-generating statuses
const REVENUE_STATUSES = ['Paid', 'Processing', 'Processed', 'Delivered'];

export async function GET(req: Request) {
  const authCheck = await validateRouteAuth({
    requiredScopes: ['analytics:read'],
  });
  if (authCheck.error) return authCheck.error;

  const { role, workplaceIds } = authCheck.user!;

  if (role === 'admin' && workplaceIds.length === 0) {
    return NextResponse.json({
      period: 'Empty',
      totalCustomers: 0,
      totalOrders: 0,
      financials: {
        revenueByCurrency: {},
        expenseByCurrency: {},
        netByCurrency: {},
        canceledTotalZero: 0,
      },
      orderPipeline: {
        canceled: { count: 0, orderIds: [] },
        stuckAtPaid: { count: 0, orderIds: [] },
        processing: { count: 0, orderIds: [] },
        processed: { count: 0, orderIds: [] },
        delivered: { count: 0, orderIds: [] },
        initiated: { count: 0, orderIds: [] },
        confirmed: { count: 0, orderIds: [] },
      },
    });
  }

  const { searchParams } = new URL(req.url);
  const workplaceIdParam = searchParams.get('workplaceId');
  const startDateParam = searchParams.get('startDate');
  const endDateParam = searchParams.get('endDate');
  const spotDateParam = searchParams.get('date');

  // 1. Resolve permitted workplaces
  let targetWorkplaceIds: string[] = [];
  if (role === 'superadmin') {
    if (workplaceIdParam) {
      targetWorkplaceIds = [workplaceIdParam];
    }
  } else {
    if (workplaceIdParam) {
      if (!workplaceIds.includes(workplaceIdParam)) {
        return NextResponse.json(
          { message: 'Forbidden: Unauthorized workplace access' },
          { status: 403 }
        );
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

  // 2. Resolve Date Filtering (Default: current month from day 1 to now)
  const dateFilter: any = {};
  if (spotDateParam) {
    const start = new Date(spotDateParam);
    start.setHours(0, 0, 0, 0);
    const end = new Date(spotDateParam);
    end.setHours(23, 59, 59, 999);
    dateFilter.gte = start;
    dateFilter.lte = end;
  } else if (startDateParam || endDateParam) {
    if (startDateParam) dateFilter.gte = new Date(startDateParam);
    if (endDateParam) {
      const end = new Date(endDateParam);
      end.setHours(23, 59, 59, 999);
      dateFilter.lte = end;
    }
  } else {
    // Current month default
    const now = new Date();
    dateFilter.gte = new Date(now.getFullYear(), now.getMonth(), 1);
    dateFilter.lte = now;
  }

  try {
    // 3. Fetch all metrics in parallel
    const [
      totalCustomers,
      totalOrders,
      revenueGroups,
      expenseGroups,
      canceledOrders,
      stuckAtPaidOrders,
      processingOrders,
      processedOrders,
      deliveredOrders,
      initiatedOrders,
      confirmedOrders,
    ] = await Promise.all([
      // Total Unique Customers who placed orders in this scope & time
      prisma.order
        .groupBy({
          by: ['userId'],
          where: { ...workplaceFilter, createdAt: dateFilter },
        })
        .then((g) => g.length),

      // Total Orders in scope
      prisma.order.count({
        where: { ...workplaceFilter, createdAt: dateFilter },
      }),

      // Revenue: Orders in ['Paid', 'Processing', 'Processed', 'Delivered']
      prisma.order.groupBy({
        by: ['currencyCode'],
        where: {
          ...workplaceFilter,
          status: { in: REVENUE_STATUSES },
          createdAt: dateFilter,
        },
        _sum: { netamount: true },
      }),

      // Expenses: Grouped by Currency
      prisma.expense.groupBy({
        by: ['currencyCode'],
        where: {
          ...workplaceFilter,
          createdAt: dateFilter,
        },
        _sum: { Amount: true },
      }),

      // Canceled Orders (Zero Income)
      prisma.order.findMany({
        where: { ...workplaceFilter, status: 'Canceled', createdAt: dateFilter },
        select: { id: true },
      }),

      // Stuck at Paid (Paid but not started processing)
      prisma.order.findMany({
        where: { ...workplaceFilter, status: 'Paid', createdAt: dateFilter },
        select: { id: true },
      }),

      // Processing
      prisma.order.findMany({
        where: { ...workplaceFilter, status: 'Processing', createdAt: dateFilter },
        select: { id: true },
      }),

      // Processed (Ready / Awaiting delivery)
      prisma.order.findMany({
        where: { ...workplaceFilter, status: 'Processed', createdAt: dateFilter },
        select: { id: true },
      }),

      // Delivered
      prisma.order.findMany({
        where: { ...workplaceFilter, status: 'Delivered', createdAt: dateFilter },
        select: { id: true },
      }),

      // Initiated
      prisma.order.findMany({
        where: { ...workplaceFilter, status: 'Initiated', createdAt: dateFilter },
        select: { id: true },
      }),

      // Confirmed
      prisma.order.findMany({
        where: { ...workplaceFilter, status: 'Confirmed', createdAt: dateFilter },
        select: { id: true },
      }),
    ]);

    // 4. Calculate Revenue, Expense, and Net Balance per Currency
    const revenueByCurrency: Record<string, number> = {};
    for (const r of revenueGroups) {
      revenueByCurrency[r.currencyCode] = r._sum.netamount?.toNumber() ?? 0;
    }

    const expenseByCurrency: Record<string, number> = {};
    for (const e of expenseGroups) {
      expenseByCurrency[e.currencyCode] = e._sum.Amount?.toNumber() ?? 0;
    }

    const allCurrencies = Array.from(
      new Set([...Object.keys(revenueByCurrency), ...Object.keys(expenseByCurrency)])
    );

    const netByCurrency: Record<string, number> = {};
    for (const curr of allCurrencies) {
      const rev = revenueByCurrency[curr] || 0;
      const exp = expenseByCurrency[curr] || 0;
      netByCurrency[curr] = rev - exp;
    }

    return NextResponse.json({
      filter: {
        workplaceId: workplaceIdParam || 'ALL_ACCESSIBLE',
        dateRange: dateFilter,
      },
      totalCustomers,
      totalOrders,
      financials: {
        revenueByCurrency,
        expenseByCurrency,
        netByCurrency,
        canceledTotalZero: canceledOrders.length, // Canceled counted as 0 income
      },
      orderPipeline: {
        canceled: {
          count: canceledOrders.length,
          orderIds: canceledOrders.map((o) => o.id),
        },
        stuckAtPaid: {
          count: stuckAtPaidOrders.length,
          orderIds: stuckAtPaidOrders.map((o) => o.id),
        },
        processing: {
          count: processingOrders.length,
          orderIds: processingOrders.map((o) => o.id),
        },
        processed: {
          count: processedOrders.length,
          orderIds: processedOrders.map((o) => o.id),
        },
        delivered: {
          count: deliveredOrders.length,
          orderIds: deliveredOrders.map((o) => o.id),
        },
        initiated: {
          count: initiatedOrders.length,
          orderIds: initiatedOrders.map((o) => o.id),
        },
        confirmed: {
          count: confirmedOrders.length,
          orderIds: confirmedOrders.map((o) => o.id),
        },
      },
    });
  } catch (error) {
    console.error('Dashboard overview error:', error);
    return NextResponse.json(
      { message: 'Internal Server Error' },
      { status: 500 }
    );
  }
}