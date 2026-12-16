// app/api/address/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCheck = await validateRouteAuth({ superadminOnly: true });
  if (authCheck.error) return authCheck.error;

  try {
    const { id } = await params;
    const { isActive } = await req.json();

    if (typeof isActive !== 'boolean') {
      return NextResponse.json(
        { message: 'isActive must be a boolean' },
        { status: 400 }
      );
    }

    const existing = await prisma.companyAddress.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { message: 'Address not found' },
        { status: 404 }
      );
    }

    await prisma.companyAddress.update({
      where: { id },
      data: { isActive },
    });

    return NextResponse.json({ message: 'Address updated successfully' });
  } catch (error) {
    return NextResponse.json(
      { message: 'Failed to update address status' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCheck = await validateRouteAuth({ superadminOnly: true });
  if (authCheck.error) return authCheck.error;

  try {
    const { id } = await params;

    const existing = await prisma.companyAddress.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { message: 'Address not found' },
        { status: 404 }
      );
    }

    await prisma.companyAddress.delete({ where: { id } });

    return NextResponse.json({ message: 'Address deleted' });
  } catch (error) {
    return NextResponse.json(
      { message: 'Failed to delete address' },
      { status: 500 }
    );
  }
}