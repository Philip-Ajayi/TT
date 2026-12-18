// app/api/dashboard/spread/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';
import { Prisma } from '@/generated/prisma/client';

export async function GET(req: Request) {
  const authCheck = await validateRouteAuth({
    requiredScopes: ['analytics:read'],
  });
  if (authCheck.error) return authCheck.error;

  const { role, workplaceIds } = authCheck.user!;
  const { searchParams } = new URL(req.url);
  const workplaceIdParam = searchParams.get('workplaceId');
  const startDate = searchParams.get('startDate');
  const endDate = searchParams.get('endDate');
  const spotDate = searchParams.get('date');
  const page = parseInt(searchParams.get('page') || '1', 10);
  const limit = parseInt(searchParams.get('limit') || '20', 10);
  const offset = (page - 1) * limit;

  // Resolve target workplace IDs
  let targetWorkplaceIds: string[] = [];
  if (role === 'superadmin') {
    if (workplaceIdParam) targetWorkplaceIds = [workplaceIdParam];
  } else {
    if (workplaceIds.length === 0) {
      return NextResponse.json({
        transactions: [],
        pagination: { page, limit, totalCount: 0, totalPages: 0 },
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

  // Date setup: Default to current month if unspecified
  let start: Date;
  let end: Date;

  if (spotDate) {
    start = new Date(spotDate);
    start.setHours(0, 0, 0, 0);
    end = new Date(spotDate);
    end.setHours(23, 59, 59, 999);
  } else if (startDate || endDate) {
    start = startDate ? new Date(startDate) : new Date('1900-01-01');
    end = endDate ? new Date(endDate) : new Date();
    if (endDate) end.setHours(23, 59, 59, 999);
  } else {
    const now = new Date();
    start = new Date(now.getFullYear(), now.getMonth(), 1);
    end = now;
  }

  const orderDateCondition = Prisma.sql`AND o."createdAt" >= ${start} AND o."createdAt" <= ${end}`;
  const expenseDateCondition = Prisma.sql`AND e."createdAt" >= ${start} AND e."createdAt" <= ${end}`;

  const orderWorkplaceCondition =
    targetWorkplaceIds.length > 0
      ? Prisma.sql`AND o."companyAddressId" IN (${Prisma.join(targetWorkplaceIds)})`
      : Prisma.empty;

  const expenseWorkplaceCondition =
    targetWorkplaceIds.length > 0
      ? Prisma.sql`AND e."companyAddressId" IN (${Prisma.join(targetWorkplaceIds)})`
      : Prisma.empty;

  try {
    const transactions = await prisma.$queryRaw<any[]>`
      SELECT * FROM (
        SELECT
          'inflow' AS type,
          o.id,
          o."userId" AS "userId",
          u.name AS "userName",
          o.netamount AS amount,
          o."currencyCode" AS "currencyCode",
          o.status AS status,
          o."createdAt" AS date
        FROM "Order" o
        JOIN "User" u ON o."userId" = u.id
        WHERE o.status IN ('Paid', 'Processing', 'Processed', 'Delivered')
          ${orderDateCondition}
          ${orderWorkplaceCondition}
        UNION ALL
        SELECT
          'outflow' AS type,
          e.id,
          e.creator AS "userId",
          e.category AS "userName",
          e."Amount" AS amount,
          e."currencyCode" AS "currencyCode",
          'Expense' AS status,
          e."createdAt" AS date
        FROM "Expense" e
        WHERE 1=1
          ${expenseDateCondition}
          ${expenseWorkplaceCondition}
      ) combined
      ORDER BY date DESC
      LIMIT ${limit} OFFSET ${offset}
    `;

    const countResult = await prisma.$queryRaw<[{ count: bigint }]>`
      SELECT COUNT(*) as count FROM (
        SELECT o.id FROM "Order" o
        WHERE o.status IN ('Paid', 'Processing', 'Processed', 'Delivered')
          ${orderDateCondition}
          ${orderWorkplaceCondition}
        UNION ALL
        SELECT e.id FROM "Expense" e
        WHERE 1=1
          ${expenseDateCondition}
          ${expenseWorkplaceCondition}
      ) combined
    `;
    const totalCount = Number(countResult[0].count);

    return NextResponse.json({
      transactions,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    });
  } catch (error) {
    console.error('Dashboard spread error:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}