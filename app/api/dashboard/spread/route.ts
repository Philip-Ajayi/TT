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
  const startDate = searchParams.get('startDate');
  const endDate = searchParams.get('endDate');
  const page = parseInt(searchParams.get('page') || '1', 10);
  const limit = parseInt(searchParams.get('limit') || '20', 10);
  const offset = (page - 1) * limit;

  if (role === 'admin' && workplaceIds.length === 0) {
    return NextResponse.json({
      transactions: [],
      pagination: { page, limit, totalCount: 0, totalPages: 0 },
    });
  }

  const start = startDate ? new Date(startDate) : new Date('1900-01-01');
  const end = endDate ? new Date(endDate) : new Date('2100-01-01');
  if (endDate) end.setHours(23, 59, 59, 999);

  const paymentDateCondition =
    startDate || endDate
      ? Prisma.sql`AND o."paymentDate" >= ${start} AND o."paymentDate" <= ${end}`
      : Prisma.empty;

  const expenseDateCondition =
    startDate || endDate
      ? Prisma.sql`AND e."createdAt" >= ${start} AND e."createdAt" <= ${end}`
      : Prisma.empty;

  const orderWorkplaceCondition =
    role === 'admin'
      ? Prisma.sql`AND o."companyAddressId" IN (${Prisma.join(workplaceIds)})`
      : Prisma.empty;

  const expenseWorkplaceCondition =
    role === 'admin'
      ? Prisma.sql`AND e."companyAddressId" IN (${Prisma.join(workplaceIds)})`
      : Prisma.empty;

  try {
    const transactions = await prisma.$queryRaw<any[]>`
      SELECT * FROM (
        SELECT
          'payment' AS type,
          o.id,
          o."userId" AS "userId",
          u.name AS "userName",
          o.netamount AS amount,
          o."currencyCode" AS "currencyCode",
          o."paymentDate" AS date
        FROM "Order" o
        JOIN "User" u ON o."userId" = u.id
        WHERE o."paymentDate" IS NOT NULL ${paymentDateCondition} ${orderWorkplaceCondition}
        UNION ALL
        SELECT
          'expense' AS type,
          e.id,
          e.creator AS "adminId",
          e.category AS "category",
          e."Amount" AS amount,
          e."currencyCode" AS "currencyCode",
          e."createdAt" AS date
        FROM "Expense" e
        WHERE 1=1 ${expenseDateCondition} ${expenseWorkplaceCondition}
      ) combined
      ORDER BY date DESC
      LIMIT ${limit} OFFSET ${offset}
    `;

    const countResult = await prisma.$queryRaw<[{ count: bigint }]>`
      SELECT COUNT(*) as count FROM (
        SELECT o.id FROM "Order" o WHERE o."paymentDate" IS NOT NULL ${paymentDateCondition} ${orderWorkplaceCondition}
        UNION ALL
        SELECT e.id FROM "Expense" e WHERE 1=1 ${expenseDateCondition} ${expenseWorkplaceCondition}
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