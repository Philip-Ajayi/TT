// app/api/expenses/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';

export async function POST(req: Request) {
  const authCheck = await validateRouteAuth({
    requiredScopes: ['analytics:read'],
  });
  if (authCheck.error) return authCheck.error;

  const { id: adminId, name: adminName, role, workplaceIds } = authCheck.user!;

  try {
    const body = await req.json();
    const { companyAddressId, amount, currencyCode = 'NGN', category } = body;

    if (!companyAddressId || amount === undefined || amount === null || !category) {
      return NextResponse.json(
        { message: 'companyAddressId, amount, and category are required' },
        { status: 400 }
      );
    }

    const parsedAmount = Number(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      return NextResponse.json(
        { message: 'Amount must be a positive number' },
        { status: 400 }
      );
    }

    // Role workplace security: admins can only log expenses for their assigned workplace(s)
    if (role === 'admin' && !workplaceIds.includes(companyAddressId)) {
      return NextResponse.json(
        { message: 'Forbidden: You are not assigned to this workplace' },
        { status: 403 }
      );
    }

    // Verify company address exists
    const address = await prisma.companyAddress.findUnique({
      where: { id: companyAddressId },
    });
    if (!address) {
      return NextResponse.json(
        { message: 'Invalid companyAddressId' },
        { status: 404 }
      );
    }

    const expense = await prisma.expense.create({
      data: {
        companyAddressId,
        Amount: parsedAmount,
        currencyCode: currencyCode.toUpperCase(),
        category: category.trim(),
        creator: adminName || adminId,
        approvedBy: role === 'superadmin' ? 'superadmin' : null,
      },
    });

    return NextResponse.json(
      { message: 'Expense logged successfully', expense },
      { status: 201 }
    );
  } catch (error) {
    console.error('Expense creation error:', error);
    return NextResponse.json(
      { message: 'Internal Server Error' },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  const authCheck = await validateRouteAuth({
    requiredScopes: ['analytics:read'],
  });
  if (authCheck.error) return authCheck.error;

  const { role, workplaceIds } = authCheck.user!;
  const { searchParams } = new URL(req.url);

  const workplaceId = searchParams.get('workplaceId');
  const startDate = searchParams.get('startDate');
  const endDate = searchParams.get('endDate');
  const spotDate = searchParams.get('date');

  let targetWorkplaceIds: string[] = [];
  if (role === 'superadmin') {
    if (workplaceId) targetWorkplaceIds = [workplaceId];
  } else {
    if (workplaceIds.length === 0) {
      return NextResponse.json({ expenses: [], total: 0 });
    }
    if (workplaceId) {
      if (!workplaceIds.includes(workplaceId)) {
        return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
      }
      targetWorkplaceIds = [workplaceId];
    } else {
      targetWorkplaceIds = workplaceIds;
    }
  }

  const whereClause: any = {};
  if (targetWorkplaceIds.length > 0) {
    whereClause.companyAddressId = { in: targetWorkplaceIds };
  }

  // Date filtering (defaults to current month if nothing passed)
  if (spotDate) {
    const start = new Date(spotDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(spotDate);
    end.setHours(23, 59, 59, 999);
    whereClause.createdAt = { gte: start, lte: end };
  } else if (startDate || endDate) {
    whereClause.createdAt = {};
    if (startDate) whereClause.createdAt.gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      whereClause.createdAt.lte = end;
    }
  } else {
    const now = new Date();
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    whereClause.createdAt = { gte: firstDayOfMonth, lte: now };
  }

  try {
    const expenses = await prisma.expense.findMany({
      where: whereClause,
      include: {
        companyAddress: { select: { address: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ expenses, total: expenses.length });
  } catch (error) {
    console.error('Fetch expenses error:', error);
    return NextResponse.json(
      { message: 'Internal Server Error' },
      { status: 500 }
    );
  }
}