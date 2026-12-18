// app/api/dashboard/users/route.ts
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

  const search = (searchParams.get('search') || '').trim();
  const workplaceIdParam = searchParams.get('workplaceId');
  const startDate = searchParams.get('startDate');
  const endDate = searchParams.get('endDate');
  const spotDate = searchParams.get('date');

  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const limit = Math.max(1, parseInt(searchParams.get('limit') || '20', 10));
  const offset = (page - 1) * limit;

  // 1. Resolve accessible workplaces
  let targetWorkplaceIds: string[] = [];
  if (role === 'superadmin') {
    if (workplaceIdParam) targetWorkplaceIds = [workplaceIdParam];
  } else {
    if (workplaceIds.length === 0) {
      return NextResponse.json({
        users: [],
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

  // 2. Date filters (optional for user list; if omitted, checks all-time orders for these users)
  let dateCondition = Prisma.empty;
  if (spotDate) {
    const start = new Date(spotDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(spotDate);
    end.setHours(23, 59, 59, 999);
    dateCondition = Prisma.sql`AND wo."createdAt" >= ${start} AND wo."createdAt" <= ${end}`;
  } else if (startDate || endDate) {
    const start = startDate ? new Date(startDate) : new Date('1900-01-01');
    const end = endDate ? new Date(endDate) : new Date();
    if (endDate) end.setHours(23, 59, 59, 999);
    dateCondition = Prisma.sql`AND wo."createdAt" >= ${start} AND wo."createdAt" <= ${end}`;
  }

  // 3. SQL workplace fragments
  const workplaceOrderCondition =
    targetWorkplaceIds.length > 0
      ? Prisma.sql`AND wo."companyAddressId" IN (${Prisma.join(targetWorkplaceIds)})`
      : Prisma.empty;

  // Restricts user listing to customers who have placed at least one order in the targeted workplace(s)
  const userBelongsToWorkplaceCondition =
    targetWorkplaceIds.length > 0
      ? Prisma.sql`AND EXISTS (
          SELECT 1 FROM "Order" wo
          WHERE wo."userId" = u.id
            ${workplaceOrderCondition}
        )`
      : Prisma.empty;

  // Search filter
  const searchCondition = search
    ? Prisma.sql`AND (u.name ILIKE ${'%' + search + '%'} OR u.email ILIKE ${'%' + search + '%'})`
    : Prisma.empty;

  try {
    // 4. Query paginated customers with paid order count and per-currency spend breakdown
    const rawUsers = await prisma.$queryRaw<any[]>`
      SELECT
        u.id,
        u.name,
        u.email,
        u.role,
        u."createdAt",
        COALESCE(stats.order_count, 0)::int AS "totalOrders",
        COALESCE(stats.paid_count, 0)::int AS "paidOrdersCount",
        COALESCE(stats.spent_by_currency, '{}'::jsonb) AS "spentByCurrency"
      FROM "User" u
      LEFT JOIN (
        SELECT
          per_curr."userId",
          SUM(per_curr.order_count)::int AS order_count,
          SUM(per_curr.paid_count)::int AS paid_count,
          COALESCE(
            jsonb_object_agg(per_curr."currencyCode", per_curr.curr_total)
              FILTER (WHERE per_curr.paid_count > 0 AND per_curr."currencyCode" IS NOT NULL),
            '{}'::jsonb
          ) AS spent_by_currency
        FROM (
          SELECT
            wo."userId",
            wo."currencyCode",
            COUNT(*)::int AS order_count,
            COUNT(CASE WHEN wo.status IN ('Paid', 'Processing', 'Processed', 'Delivered') THEN 1 END)::int AS paid_count,
            SUM(CASE WHEN wo.status IN ('Paid', 'Processing', 'Processed', 'Delivered') THEN COALESCE(wo.netamount, 0) ELSE 0 END)::float8 AS curr_total
          FROM "Order" wo
          WHERE 1=1
            ${workplaceOrderCondition}
            ${dateCondition}
          GROUP BY wo."userId", wo."currencyCode"
        ) per_curr
        GROUP BY per_curr."userId"
      ) stats ON u.id = stats."userId"
      WHERE u.role = 'customer'
        ${searchCondition}
        ${userBelongsToWorkplaceCondition}
      ORDER BY "paidOrdersCount" DESC, u.name ASC
      LIMIT ${limit} OFFSET ${offset}
    `;

    // Normalize spentByCurrency in case the driver serializes jsonb as a string
    const users = rawUsers.map((u) => ({
      ...u,
      spentByCurrency:
        typeof u.spentByCurrency === 'string'
          ? JSON.parse(u.spentByCurrency)
          : u.spentByCurrency || {},
    }));

    // 5. Total count for pagination
    const countResult = await prisma.$queryRaw<[{ count: bigint }]>`
      SELECT COUNT(*) as count
      FROM "User" u
      WHERE u.role = 'customer'
        ${searchCondition}
        ${userBelongsToWorkplaceCondition}
    `;
    const totalCount = Number(countResult[0]?.count || 0);

    return NextResponse.json({
      users,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    });
  } catch (error) {
    console.error('Dashboard users query error:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}
