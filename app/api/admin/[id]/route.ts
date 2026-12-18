// app/api/admin/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';
import { ALL_SCOPES, AdminScope } from '@/lib/scopes';

function parseWorkspaceIds(body: any): string[] {
  if (Array.isArray(body.workspaceIds)) {
    const validIds = body.workspaceIds
      .filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0)
      .map((id: string) => id.trim());
    return Array.from(new Set(validIds));
  }
  if (typeof body.workspaceId === 'string' && body.workspaceId.trim()) {
    return [body.workspaceId.trim()];
  }
  return [];
}

function validateScopes(rawScopes: unknown): { valid: boolean; scopes: AdminScope[]; invalid: string[] } {
  if (!Array.isArray(rawScopes)) {
    return { valid: false, scopes: [], invalid: ['scopes must be an array'] };
  }
  const unique = Array.from(new Set(rawScopes));
  const invalid = unique
    .filter((s) => typeof s !== 'string' || !ALL_SCOPES.includes(s as AdminScope))
    .map((s) => String(s));

  return {
    valid: invalid.length === 0,
    scopes: unique as AdminScope[],
    invalid,
  };
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCheck = await validateRouteAuth({ superadminOnly: true });
  if (authCheck.error) return authCheck.error;

  const superadmin = authCheck.user!;
  const { id: adminId } = await params;

  try {
    const body = await req.json();
    const { action } = body;

    const targetUser = await prisma.user.findUnique({
      where: { id: adminId },
      select: {
        id: true,
        email: true,
        role: true,
        scopes: true,
        workplaces: { select: { id: true } },
      },
    });

    if (!targetUser) {
      return NextResponse.json({ message: 'User not found' }, { status: 404 });
    }

    if (targetUser.role === 'superadmin') {
      return NextResponse.json(
        { message: 'Cannot modify a superadmin account via this route' },
        { status: 403 }
      );
    }

    let logDetails = '';

    // ==========================================
    // ACTION 1: REVERT TO CUSTOMER
    // ==========================================
    if (action === 'revertToCustomer') {
      await prisma.user.update({
        where: { id: adminId },
        data: {
          role: 'customer',
          adminApproved: false,
          scopes: [],
          workplaces: { set: [] },
        },
      });
      logDetails = `Reverted ${targetUser.email} to customer (cleared all scopes & workplaces)`;
    }

    // ==========================================
    // ACTION 2: APPROVE ADMIN
    // (Must have at least one workplace AND at least one scope)
    // ==========================================
    else if (action === 'approve') {
      const workspaceIds = parseWorkspaceIds(body);
      if (workspaceIds.length === 0) {
        return NextResponse.json(
          { message: 'Approval requires at least one assigned workplace' },
          { status: 400 }
        );
      }

      if (body.scopes === undefined || !Array.isArray(body.scopes) || body.scopes.length === 0) {
        return NextResponse.json(
          { message: 'Approval requires at least one assigned permission scope' },
          { status: 400 }
        );
      }

      const scopeCheck = validateScopes(body.scopes);
      if (!scopeCheck.valid) {
        return NextResponse.json(
          { message: `Invalid scopes: ${scopeCheck.invalid.join(', ')}` },
          { status: 400 }
        );
      }

      const existingWorkspaces = await prisma.companyAddress.findMany({
        where: { id: { in: workspaceIds } },
        select: { id: true },
      });
      if (existingWorkspaces.length !== workspaceIds.length) {
        return NextResponse.json(
          { message: 'One or more specified workspaces do not exist' },
          { status: 404 }
        );
      }

      await prisma.user.update({
        where: { id: adminId },
        data: {
          role: 'admin',
          adminApproved: true,
          scopes: scopeCheck.scopes,
          workplaces: {
            set: workspaceIds.map((id) => ({ id })),
          },
        },
      });

      logDetails = `Approved admin ${targetUser.email} with workplaces [${workspaceIds.join(', ')}] and scopes [${scopeCheck.scopes.join(', ')}]`;
    }

    // ==========================================
    // ACTION 3: UPDATE ACCESS / WORKPLACES / SCOPES
    // (Demotes automatically if scopes OR workplaces become empty)
    // ==========================================
    else if (
      action === 'updateAccess' ||
      action === 'changeWorkspace' ||
      action === 'changeScopes' ||
      action === 'addAllScopes' ||
      action === 'removeAllScopes'
    ) {
      let finalWorkplaceIds: string[] = targetUser.workplaces.map((w) => w.id);
      let finalScopes: string[] = targetUser.scopes;

      // Handle Workspaces update if sent
      if (body.workspaceIds !== undefined || body.workspaceId !== undefined) {
        finalWorkplaceIds = parseWorkspaceIds(body);
      }

      // Handle Scopes update if sent
      if (action === 'addAllScopes') {
        finalScopes = [...ALL_SCOPES];
      } else if (action === 'removeAllScopes') {
        finalScopes = [];
      } else if (body.scopes !== undefined) {
        const scopeCheck = validateScopes(body.scopes);
        if (!scopeCheck.valid) {
          return NextResponse.json(
            { message: `Invalid scopes: ${scopeCheck.invalid.join(', ')}` },
            { status: 400 }
          );
        }
        finalScopes = scopeCheck.scopes;
      }

      // Validate workspace IDs exist in DB if any remain
      if (finalWorkplaceIds.length > 0) {
        const count = await prisma.companyAddress.count({
          where: { id: { in: finalWorkplaceIds } },
        });
        if (count !== finalWorkplaceIds.length) {
          return NextResponse.json(
            { message: 'One or more specified workspaces do not exist' },
            { status: 404 }
          );
        }
      }

      // ── RULE ENFORCEMENT: ──────────────────────────────────────
      // If either workplaces OR scopes are empty, demote to customer!
      if (finalWorkplaceIds.length === 0 || finalScopes.length === 0) {
        await prisma.user.update({
          where: { id: adminId },
          data: {
            role: 'customer',
            adminApproved: false,
            scopes: [],
            workplaces: { set: [] },
          },
        });

        const reason =
          finalWorkplaceIds.length === 0 && finalScopes.length === 0
            ? 'no workspaces and no scopes remaining'
            : finalWorkplaceIds.length === 0
            ? 'no assigned workplaces remaining'
            : 'no assigned scopes remaining';

        logDetails = `Demoted ${targetUser.email} to customer because of ${reason}`;

        await prisma.adminLog.create({
          data: {
            adminId: superadmin.id,
            adminName: superadmin.name || 'Superadmin',
            action: 'ADMIN_DEMOTED_TO_CUSTOMER',
            targetId: adminId,
            details: logDetails,
          },
        });

        return NextResponse.json({
          message: `Admin demoted to customer role because they have ${reason}.`,
          demoted: true,
        });
      }

      // Admin has valid workplaces & scopes -> persist updates
      await prisma.user.update({
        where: { id: adminId },
        data: {
          role: 'admin',
          adminApproved: true,
          scopes: finalScopes,
          workplaces: {
            set: finalWorkplaceIds.map((id) => ({ id })),
          },
        },
      });

      logDetails = `Updated ${targetUser.email}: workplaces [${finalWorkplaceIds.join(', ')}], scopes [${finalScopes.join(', ')}]`;
    } else {
      return NextResponse.json(
        { message: 'Invalid action specified' },
        { status: 400 }
      );
    }

    // Audit Log
    await prisma.adminLog.create({
      data: {
        adminId: superadmin.id,
        adminName: superadmin.name || 'Superadmin',
        action: `ADMIN_${action.toUpperCase()}`,
        targetId: adminId,
        details: logDetails,
      },
    });

    return NextResponse.json({ message: 'Operation completed successfully', demoted: false });
  } catch (error) {
    console.error('Admin management PATCH error:', error);
    return NextResponse.json(
      { message: 'Internal Server Error' },
      { status: 500 }
    );
  }
}