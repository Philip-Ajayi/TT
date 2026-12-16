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
  const search = searchParams.get('search') || '';
  const page = parseInt(searchParams.get('page') || '1', 10);
  const limit = parseInt(searchParams.get('limit') || '20', 10);
  const offset = (page - 1) * limit;

  if (role === 'admin' && workplaceIds.length === 0) {
    return NextResponse.json({
      users: [],
      pagination: { page, limit, totalCount: 0, totalPages: 0 },
    });
  }

  const paidOrderWorkplaceFilter =
    role === 'admin'
      ? Prisma.sql`AND "companyAddressId" IN (${Prisma.join(workplaceIds)})`
      : Prisma.empty;

  const userWorkplaceFilter =
    role === 'admin'
      ? Prisma.sql`AND EXISTS (
          SELECT 1 FROM "Order" wo
          WHERE wo."userId" = u.id
            AND wo."companyAddressId" IN (${Prisma.join(workplaceIds)})
        )`
      : Prisma.empty;

  try {
    const users = await prisma.$queryRaw<any[]>`
      SELECT
        u.id,
        u.name,
        u.email,
        u.role,
        u."createdAt",
        COALESCE(p.paid_count, 0)::int AS "paidCount"
      FROM "User" u
      LEFT JOIN (
        SELECT "userId", COUNT(*)::int AS paid_count
        FROM "Order"
        WHERE "paymentDate" IS NOT NULL ${paidOrderWorkplaceFilter}
        GROUP BY "userId"
      ) p ON u.id = p."userId"
      WHERE (
        ${search} = '' OR
        u.name ILIKE ${'%' + search + '%'} OR
        u.email ILIKE ${'%' + search + '%'}
      )
      ${userWorkplaceFilter}
      ORDER BY "paidCount" DESC, u.name ASC
      LIMIT ${limit} OFFSET ${offset}
    `;

    const countResult = await prisma.$queryRaw<[{ count: bigint }]>`
      SELECT COUNT(*) as count
      FROM "User" u
      WHERE (
        ${search} = '' OR
        u.name ILIKE ${'%' + search + '%'} OR
        u.email ILIKE ${'%' + search + '%'}
      )
      ${userWorkplaceFilter}
    `;
    const totalCount = Number(countResult[0].count);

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
    console.error('Users list error:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}