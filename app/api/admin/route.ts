// app/api/admin/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';
import { ALL_SCOPES, AdminScope } from '@/lib/scopes';
import { SUPERADMIN_EMAILS } from '@/lib/constants';
import { sendAdminInviteEmail } from '@/lib/email';
import { randomUUID } from 'crypto';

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
        adminApproved: 'asc',
      },
    });

    const formattedAdmins = admins.map((admin) => ({
      id: admin.id,
      name: admin.name,
      email: admin.email,
      adminApproved: admin.adminApproved,
      scopes: admin.scopes ?? [],
      workspaces: admin.workplaces,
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

// 👇 NEW: POST /api/admin to Invite Admin directly
export async function POST(req: Request) {
  const authCheck = await validateRouteAuth({ superadminOnly: true });
  if (authCheck.error) return authCheck.error;

  const superadmin = authCheck.user!;

  try {
    const body = await req.json();
    const rawEmail = body.email?.trim().toLowerCase();

    if (!rawEmail || !/^\S+@\S+\.\S+$/.test(rawEmail)) {
      return NextResponse.json({ message: 'A valid email address is required.' }, { status: 400 });
    }

    if (SUPERADMIN_EMAILS.includes(rawEmail)) {
      return NextResponse.json({ message: 'This email belongs to a Superadmin.' }, { status: 400 });
    }

    const workspaceIds: string[] = Array.isArray(body.workspaceIds)
      ? Array.from(new Set(body.workspaceIds.filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0)))
      : [];

    if (workspaceIds.length === 0) {
      return NextResponse.json({ message: 'Please assign at least one facility workplace.' }, { status: 400 });
    }

    const scopes: AdminScope[] = Array.isArray(body.scopes)
      ? body.scopes.filter((s: unknown): s is AdminScope => typeof s === 'string' && ALL_SCOPES.includes(s as AdminScope))
      : [];

    if (scopes.length === 0) {
      return NextResponse.json({ message: 'Please assign at least one permission scope.' }, { status: 400 });
    }

    // Verify workplaces exist
    const validCount = await prisma.companyAddress.count({
      where: { id: { in: workspaceIds } },
    });
    if (validCount !== workspaceIds.length) {
      return NextResponse.json({ message: 'One or more selected workplaces do not exist.' }, { status: 404 });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: rawEmail },
      include: { accounts: true },
    });

    let targetUserId = '';
    let isExisting = false;
    const origin = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    if (existingUser) {
      if (existingUser.role === 'superadmin') {
        return NextResponse.json({ message: 'Cannot modify a superadmin account.' }, { status: 403 });
      }

      if (existingUser.role === 'admin' && existingUser.adminApproved) {
        return NextResponse.json(
          { message: 'This user is already an approved admin. Use "Manage Access" to update them.' },
          { status: 400 }
        );
      }

      isExisting = true;
      targetUserId = existingUser.id;

      // Upgrade existing customer or approve pending admin
      await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          role: 'admin',
          adminApproved: true,
          scopes,
          workplaces: {
            set: workspaceIds.map((id) => ({ id })),
          },
        },
      });
    } else {
      // Create fresh user pre-approved with assigned workplaces and scopes
      const newUser = await prisma.user.create({
        data: {
          email: rawEmail,
          role: 'admin',
          adminApproved: true,
          scopes,
          workplaces: {
            connect: workspaceIds.map((id) => ({ id })),
          },
        },
      });

      targetUserId = newUser.id;
    }

    // Use PasswordResetToken so user can set their password or login directly with Google
    let inviteUrl = `${origin}/admin/login`;

    if (!isExisting || !existingUser?.password) {
      const token = randomUUID();
      await prisma.passwordResetToken.upsert({
        where: { identifier_token: { identifier: rawEmail, token } },
        update: { expires: new Date(Date.now() + 48 * 60 * 60 * 1000) },
        create: {
          identifier: rawEmail,
          token,
          expires: new Date(Date.now() + 48 * 60 * 60 * 1000),
        },
      });

      inviteUrl = `${origin}/reset-password?token=${token}&email=${encodeURIComponent(rawEmail)}`;
    }

    await sendAdminInviteEmail(rawEmail, inviteUrl, isExisting);

    // Audit log
    await prisma.adminLog.create({
      data: {
        adminId: superadmin.id,
        adminName: superadmin.name || 'Superadmin',
        action: 'ADMIN_INVITED',
        targetId: targetUserId,
        details: `Invited ${rawEmail} with workplaces [${workspaceIds.join(', ')}] and scopes [${scopes.join(', ')}]`,
      },
    });

    return NextResponse.json(
      { message: `Admin invitation sent successfully to ${rawEmail}.` },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('Error inviting admin:', error);
    return NextResponse.json({ message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}