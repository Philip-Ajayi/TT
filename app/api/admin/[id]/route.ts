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
      select: { id: true, email: true, role: true },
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

    switch (action) {
      case 'revertToCustomer': {
        await prisma.user.update({
          where: { id: adminId },
          data: {
            role: 'customer',
            adminApproved: false,
            scopes: [],
            workplaces: { set: [] },
          },
        });
        logDetails = `Reverted ${targetUser.email} to customer and cleared scopes/workplaces`;
        break;
      }

      case 'approve': {
        const workspaceIds = parseWorkspaceIds(body);
        if (workspaceIds.length === 0) {
          return NextResponse.json(
            { message: 'At least one workspaceId or workspaceIds array is required for approval' },
            { status: 400 }
          );
        }

        const existingWorkspaces = await prisma.companyAddress.findMany({
          where: { id: { in: workspaceIds } },
          select: { id: true },
        });
        if (existingWorkspaces.length !== workspaceIds.length) {
          return NextResponse.json(
            { message: 'One or more workspaces not found' },
            { status: 404 }
          );
        }

        let assignedScopes: AdminScope[] = [];
        if (body.scopes !== undefined) {
          const check = validateScopes(body.scopes);
          if (!check.valid) {
            return NextResponse.json(
              { message: `Invalid scopes: ${check.invalid.join(', ')}` },
              { status: 400 }
            );
          }
          assignedScopes = check.scopes;
        }

        await prisma.user.update({
          where: { id: adminId },
          data: {
            role: 'admin',
            adminApproved: true,
            scopes: assignedScopes,
            workplaces: {
              set: workspaceIds.map((id) => ({ id })),
            },
          },
        });

        logDetails = `Approved admin ${targetUser.email} with workspaces [${workspaceIds.join(', ')}] and scopes [${assignedScopes.join(', ') || 'none'}]`;
        break;
      }

      case 'changeWorkspace':
      case 'changeScopes':
      case 'updateAccess': {
        const updateData: any = {};
        const logParts: string[] = [];

        // Update workspaces if provided
        if (body.workspaceIds !== undefined || body.workspaceId !== undefined) {
          const workspaceIds = parseWorkspaceIds(body);
          if (workspaceIds.length === 0) {
            return NextResponse.json(
              { message: 'At least one workspace must be assigned' },
              { status: 400 }
            );
          }

          const existingWorkspaces = await prisma.companyAddress.findMany({
            where: { id: { in: workspaceIds } },
            select: { id: true },
          });
          if (existingWorkspaces.length !== workspaceIds.length) {
            return NextResponse.json(
              { message: 'One or more workspaces not found' },
              { status: 404 }
            );
          }

          updateData.workplaces = {
            set: workspaceIds.map((id) => ({ id })),
          };
          logParts.push(`workspaces: [${workspaceIds.join(', ')}]`);
        }

        // Update scopes if provided
        if (body.scopes !== undefined) {
          const check = validateScopes(body.scopes);
          if (!check.valid) {
            return NextResponse.json(
              { message: `Invalid scopes: ${check.invalid.join(', ')}` },
              { status: 400 }
            );
          }
          updateData.scopes = check.scopes;
          logParts.push(`scopes: [${check.scopes.join(', ') || 'none'}]`);
        }

        if (Object.keys(updateData).length === 0) {
          return NextResponse.json(
            { message: 'Provide workspaceIds/workspaceId and/or scopes to update' },
            { status: 400 }
          );
        }

        await prisma.user.update({
          where: { id: adminId },
          data: updateData,
        });

        logDetails = `Updated access for ${targetUser.email} (${logParts.join('; ')})`;
        break;
      }

      default:
        return NextResponse.json(
          {
            message:
              'Invalid action. Use "revertToCustomer", "approve", "updateAccess", "changeWorkspace", or "changeScopes"',
          },
          { status: 400 }
        );
    }

    await prisma.adminLog.create({
      data: {
        adminId: superadmin.id,
        adminName: superadmin.name || 'Superadmin',
        action: `ADMIN_${action.toUpperCase()}`,
        targetId: adminId,
        details: logDetails,
      },
    });

    return NextResponse.json({ message: 'Operation completed successfully' });
  } catch (error) {
    console.error('Admin operation error:', error);
    return NextResponse.json(
      { message: 'Internal Server Error' },
      { status: 500 }
    );
  }
}