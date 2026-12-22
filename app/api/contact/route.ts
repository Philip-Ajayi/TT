// app/api/contact/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sendAdminComplaintEmail } from '@/lib/email';
import { hasRequiredScopes } from '@/lib/scopes';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { name, email, phone, type, orderId, subject, message } = body;

    // 1. Basic validation
    if (!name?.trim() || !email?.trim() || !subject?.trim() || !message?.trim()) {
      return NextResponse.json(
        { message: 'Name, email, subject, and message are required.' },
        { status: 400 }
      );
    }

    if (!['order', 'general'].includes(type)) {
      return NextResponse.json(
        { message: 'Invalid complaint type. Must be "order" or "general".' },
        { status: 400 }
      );
    }

    let matchedOrder: any = null;

    // 2. If it's an order complaint, validate and look up the order & facility
    if (type === 'order') {
      const cleanOrderId = (orderId || '').trim();
      if (!cleanOrderId) {
        return NextResponse.json(
          { message: 'Order ID is required for order-related complaints.' },
          { status: 400 }
        );
      }

      matchedOrder = await prisma.order.findUnique({
        where: { id: cleanOrderId },
        include: {
          companyAddress: { select: { id: true, address: true } },
          user: { select: { email: true, name: true } },
        },
      });

      if (!matchedOrder) {
        return NextResponse.json(
          { message: `Order #${cleanOrderId} could not be found. Please double-check your Order ID.` },
          { status: 404 }
        );
      }
    }

    // 3. Query Target Admins:
    // - If Order issue: All Superadmins + Admins with 'orders:read' scope assigned to this order's workplace
    // - If General issue: All Superadmins + All Approved Admins across all workplaces
    let targetAdmins: { id: string; email: string; name: string | null; role: string; scopes: string[] }[] = [];

    if (type === 'order') {
      const workspaceId = matchedOrder.companyAddressId;
      const rawAdmins = await prisma.user.findMany({
        where: {
          OR: [
            { role: 'superadmin' },
            {
              role: 'admin',
              adminApproved: true,
              ...(workspaceId ? { workplaces: { some: { id: workspaceId } } } : {}),
            },
          ],
        },
        select: { id: true, email: true, name: true, role: true, scopes: true },
      });

      targetAdmins = rawAdmins.filter((a) => {
        if (a.role === 'superadmin') return true;
        return hasRequiredScopes(a.role, a.scopes, ['orders:read']);
      });
    } else {
      // General complaint: broadcast to all superadmins and all approved admins
      targetAdmins = await prisma.user.findMany({
        where: {
          OR: [
            { role: 'superadmin' },
            { role: 'admin', adminApproved: true },
          ],
        },
        select: { id: true, email: true, name: true, role: true, scopes: true },
      });
    }

    // 4. Create in-app Notifications for Admins & Company Navbar Alerts
    const formattedNotifTitle = type === 'order'
      ? `🚨 [Order Complaint] #${matchedOrder.id.toUpperCase()}: ${subject}`
      : `📩 [General Inquiry]: ${subject}`;

    const formattedNotifMsg = `${name} (${email}${phone ? ` | ${phone}` : ''}): ${message.substring(0, 150)}${message.length > 150 ? '...' : ''}`;

    await prisma.$transaction(async (tx) => {
      // Create user notification for each eligible admin
      if (targetAdmins.length > 0) {
        await tx.notification.createMany({
          data: targetAdmins.map((a) => ({
            userId: a.id,
            title: formattedNotifTitle,
            message: formattedNotifMsg,
            type: type === 'order' ? 'order_complaint' : 'general_complaint',
            orderId: matchedOrder ? matchedOrder.id : null,
          })),
        });
      }

      // Create workplace company notification (assigned workspace if order, or general alert)
      await tx.companyNotification.create({
        data: {
          title: formattedNotifTitle,
          message: formattedNotifMsg,
          type: type === 'order' ? 'order_complaint' : 'general_complaint',
          orderId: matchedOrder ? matchedOrder.id : null,
          companyAddressId: matchedOrder ? matchedOrder.companyAddressId : null,
        },
      });
    });

    // 5. Send Email in Background to All Target Admins
    Promise.allSettled(
      targetAdmins.map((admin) =>
        sendAdminComplaintEmail({
          recipientEmail: admin.email,
          adminName: admin.name,
          type,
          orderId: matchedOrder?.id,
          customerName: name,
          customerEmail: email,
          customerPhone: phone || null,
          subject,
          message,
          facilityAddress: matchedOrder?.companyAddress?.address,
        })
      )
    ).catch((err) => console.error('Failed dispatching complaint notification emails:', err));

    return NextResponse.json(
      { message: 'Your complaint/inquiry has been submitted successfully. Our team will review and follow up with you.' },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('Contact route error:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}