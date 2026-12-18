// app/api/workplaces/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';

export async function GET() {
  const authCheck = await validateRouteAuth({
    requiredScopes: ['analytics:read'],
  });
  if (authCheck.error) return authCheck.error;

  const { role, workplaceIds } = authCheck.user!;

  try {
    let whereClause: any = { isActive: true };

    if (role === 'admin') {
      if (workplaceIds.length === 0) {
        return NextResponse.json({ workplaces: [] });
      }
      whereClause.id = { in: workplaceIds };
    }

    const workplaces = await prisma.companyAddress.findMany({
      where: whereClause,
      select: { id: true, address: true },
      orderBy: { address: 'asc' },
    });

    return NextResponse.json({ workplaces });
  } catch (error) {
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}