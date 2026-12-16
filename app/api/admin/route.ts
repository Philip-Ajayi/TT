// app/api/admin/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';

export async function GET() {
  const authCheck = await validateRouteAuth({ superadminOnly: true });
  if (authCheck.error) return authCheck.error;

  try {
    const admins = await prisma.user.findMany({
      where: { role: 'admin' },
      select: {
        id: true,
        name: true,
        email: true,
        adminApproved: true,
        scopes: true,
        workplaces: {
          select: {
            id: true,
            address: true,
            isActive: true,
          },
        },
      },
      orderBy: {
        adminApproved: 'asc', // unapproved (false) first
      },
    });

    const formattedAdmins = admins.map((admin) => ({
      id: admin.id,
      name: admin.name,
      email: admin.email,
      adminApproved: admin.adminApproved,
      scopes: admin.scopes ?? [],
      workspaces: admin.workplaces,
      // Kept for backward compatibility if UI still reads `.workspace`
      workspace: admin.workplaces.length > 0 ? admin.workplaces[0] : null,
    }));

    return NextResponse.json(formattedAdmins);
  } catch (error) {
    console.error('Error fetching admins:', error);
    return NextResponse.json(
      { message: 'Internal Server Error' },
      { status: 500 }
    );
  }
}