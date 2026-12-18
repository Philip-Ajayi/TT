
// app/api/orders/[orderId]/invoice/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { validateRouteAuth } from '@/lib/auth-util';
import { sendInvoiceEmail } from '@/lib/email'; // Uses your existing email sender in lib/email

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const authCheck = await validateRouteAuth({ requiredScopes: ['orders:invoice'] });
  if (authCheck.error) return authCheck.error;

  const { id: adminId, name: adminName } = authCheck.user!;
  const { orderId } = await params;

  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        user: { select: { email: true, name: true } },
        deliveryGroups: { include: { subOrders: true } },
      },
    });

    if (!order) {
      return NextResponse.json({ message: 'Order not found' }, { status: 404 });
    }

    if (order.status === 'Initiated' || order.status === 'Canceled') {
      return NextResponse.json(
        { message: 'Invoices can only be issued for Confirmed or Paid orders' },
        { status: 400 }
      );
    }

    // Mark invoiceIssued as true
    await prisma.order.update({
      where: { id: orderId },
      data: { invoiceIssued: true },
    });

    // Send email to customer
    if (order.user?.email) {
      await sendInvoiceEmail(order.user.email, order);
    }

    // Log admin action
    await prisma.adminLog.create({
      data: {
        adminId,
        adminName: adminName || 'Admin',
        orderId,
        action: 'INVOICE_SENT',
        details: `Dispatched invoice for order ${orderId} to customer ${order.user?.email}`,
      },
    });

    return NextResponse.json({ message: 'Invoice sent successfully' });
  } catch (error) {
    console.error('Invoice send error:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}