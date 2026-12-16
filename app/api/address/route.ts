// app/api/address/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';

// GET: Fetch company addresses (superadmin sees all; others see only active)
export async function GET() {
  const authCheck = await validateRouteAuth({ allowCustomer: true });
  if (authCheck.error) return authCheck.error;

  const { role } = authCheck.user!;

  try {
    const addresses = await prisma.companyAddress.findMany({
      where: role === 'superadmin' ? undefined : { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json(addresses);
  } catch (error) {
    return NextResponse.json(
      { message: 'Internal Server Error' },
      { status: 500 }
    );
  }
}

// POST: Create a new company address (superadmin only)
export async function POST(req: Request) {
  const authCheck = await validateRouteAuth({ superadminOnly: true });
  if (authCheck.error) return authCheck.error;

  try {
    const { address, latitude, longitude, isActive } = await req.json();

    if (!address?.trim() || latitude === undefined || longitude === undefined) {
      return NextResponse.json(
        { message: 'Missing required fields: address, latitude, longitude' },
        { status: 400 }
      );
    }

    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return NextResponse.json(
        { message: 'latitude and longitude must be valid numbers' },
        { status: 400 }
      );
    }

    await prisma.companyAddress.create({
      data: {
        address: address.trim(),
        latitude: lat,
        longitude: lng,
        isActive: isActive ?? true,
      },
    });

    return NextResponse.json(
      { message: 'Company address created successfully' },
      { status: 201 }
    );
  } catch (error) {
    console.error('Address creation error:', error);
    return NextResponse.json(
      { message: 'Failed to create address' },
      { status: 500 }
    );
  }
}