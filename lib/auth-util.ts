// lib/auth-util.ts
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { NextResponse } from 'next/server';
import { AdminScope, hasRequiredScopes } from '@/lib/scopes';

export interface ValidateAuthOptions {
  allowCustomer?: boolean;
  allowUnapprovedAdmin?: boolean; // 👈 Add option if you want granular control
  requiredScopes?: AdminScope[];
  requireAll?: boolean;
  superadminOnly?: boolean;
}

export async function validateRouteAuth(
  optionsOrAllowCustomer: boolean | ValidateAuthOptions = false
) {
  const options: ValidateAuthOptions =
    typeof optionsOrAllowCustomer === 'boolean'
      ? { allowCustomer: optionsOrAllowCustomer }
      : optionsOrAllowCustomer;

  const {
    allowCustomer = false,
    allowUnapprovedAdmin = false,
    requiredScopes = [],
    requireAll = true,
    superadminOnly = false,
  } = options;

  const session = await auth();
  const userId = (session?.user as any)?.id;

  if (!session || !userId) {
    return {
      error: NextResponse.json({ message: 'Unauthorized' }, { status: 401 }),
      session: null,
      user: null,
    };
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      adminApproved: true,
      scopes: true,
      workplaces: { select: { id: true } },
    },
  });

  if (!dbUser) {
    return {
      error: NextResponse.json({ message: 'Unauthorized' }, { status: 401 }),
      session: null,
      user: null,
    };
  }

  const user = {
    id: dbUser.id,
    name: dbUser.name,
    email: dbUser.email,
    role: dbUser.role,
    adminApproved: dbUser.adminApproved,
    scopes: dbUser.scopes,
    workplaceIds: dbUser.workplaces.map((w) => w.id),
  };

  // 1. Superadmin has access to everything
  if (user.role === 'superadmin') {
    return { error: null, session, user };
  }

  if (superadminOnly) {
    return {
      error: NextResponse.json({ message: 'Forbidden' }, { status: 403 }),
      session: null,
      user: null,
    };
  }

  // 2. If it's a customer-facing or general user route:
  // Allow normal customers, AND allow unapproved admins (treated as basic users)
  if (allowCustomer) {
    if (user.role === 'customer' || (user.role === 'admin' && !user.adminApproved) || allowUnapprovedAdmin) {
      return { error: null, session, user };
    }
  }

  // 3. Admin-only route checks:
  if (user.role === 'admin') {
    if (!user.adminApproved) {
      return {
        error: NextResponse.json({ message: 'Awaiting admin approval' }, { status: 403 }),
        session: null,
        user: null,
      };
    }

    if (!hasRequiredScopes(user.role, user.scopes, requiredScopes, requireAll)) {
      return {
        error: NextResponse.json(
          { message: 'Forbidden: Insufficient scope permissions' },
          { status: 403 }
        ),
        session: null,
        user: null,
      };
    }

    return { error: null, session, user };
  }

  return {
    error: NextResponse.json({ message: 'Forbidden' }, { status: 403 }),
    session: null,
    user: null,
  };
}
