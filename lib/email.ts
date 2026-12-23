// lib/email.ts
import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM_EMAIL = process.env.FROM_EMAIL || 'onboarding@resend.dev';
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

export async function sendVerificationEmail(email: string, token: string) {
  const verificationLink = `${APP_URL}/api/auth/verify-email?token=${token}`;

  const { data, error } = await resend.emails.send({
    from: FROM_EMAIL,
    to: email,
    subject: 'Verify your email address',
    html: `
      <div style="font-family: sans-serif; max-width: 540px; margin: auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 12px;">
        <h2 style="color: #111827;">Verify Your Email</h2>
        <p style="color: #4b5563; font-size: 14px; line-height: 1.6;">
          Please confirm your email address by clicking the link below:
        </p>
        <div style="margin: 24px 0; text-align: center;">
          <a href="${verificationLink}" style="padding: 12px 24px; background-color: #0070f3; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
            Verify Email
          </a>
        </div>
        <p style="font-size: 12px; color: #9ca3af;">
          If the button doesn't work, copy and paste this URL into your browser:<br/>
          <a href="${verificationLink}" style="color: #2563eb;">${verificationLink}</a>
        </p>
      </div>
    `,
  });

  if (error) {
    console.error('Failed to send verification email via Resend:', error);
    throw new Error(`Email delivery failed: ${error.message}`);
  }

  return data;
}

export async function sendPasswordResetEmail(email: string, token: string) {
  const resetLink = `${APP_URL}/reset-password?token=${token}`;

  const { data, error } = await resend.emails.send({
    from: FROM_EMAIL,
    to: email,
    subject: 'Reset your password',
    html: `
      <div style="font-family: sans-serif; max-width: 540px; margin: auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 12px;">
        <h2 style="color: #111827;">Password Reset Request</h2>
        <p style="color: #4b5563; font-size: 14px; line-height: 1.6;">
          You requested to reset your password. Click the button below to proceed:
        </p>
        <div style="margin: 24px 0; text-align: center;">
          <a href="${resetLink}" style="padding: 12px 24px; background-color: #000000; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
            Reset Password
          </a>
        </div>
        <p style="font-size: 12px; color: #6b7280;">This link will expire shortly. If you did not make this request, you can safely ignore this email.</p>
      </div>
    `,
  });

  if (error) {
    console.error('Failed to send password reset email via Resend:', error);
    throw new Error(`Password reset email delivery failed: ${error.message}`);
  }

  return data;
}

export async function sendAdminNotification(email: string, subject: string, html: string) {
  const { data, error } = await resend.emails.send({
    from: FROM_EMAIL,
    to: email,
    subject: `[Admin Alert] ${subject}`,
    html,
  });

  if (error) {
    console.error(`Failed to send admin notification to ${email}:`, error);
  }

  return data;
}

export async function sendAdminApprovalRequestAlert({
  applicantEmail,
  applicantName,
  recipientEmails,
}: {
  applicantEmail: string;
  applicantName?: string | null;
  recipientEmails: string[];
}) {
  if (!recipientEmails.length) return;

  const dashboardUrl = `${APP_URL}/admin/users`;
  const html = `
    <div style="font-family: sans-serif; max-width: 580px; margin: auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 16px;">
      <h2 style="color: #111827; margin-bottom: 8px;">New Admin Approval Request</h2>
      <p style="color: #4b5563; font-size: 14px; line-height: 1.6;">
        A user has registered for an Administrator account and is awaiting approval:
      </p>
      <div style="background-color: #f9fafb; border-left: 4px solid #d6af55; padding: 14px 18px; margin: 18px 0; font-size: 14px;">
        <p style="margin: 4px 0;"><strong>Name:</strong> ${applicantName || 'Not specified'}</p>
        <p style="margin: 4px 0;"><strong>Email:</strong> ${applicantEmail}</p>
      </div>
      <div style="margin: 24px 0; text-align: center;">
        <a href="${dashboardUrl}" style="background-color: #d6af55; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 13px; display: inline-block;">
          Review Admin Approvals
        </a>
      </div>
    </div>
  `;

  for (const email of recipientEmails) {
    await sendAdminNotification(email, `Admin Approval Requested: ${applicantEmail}`, html);
  }
}

export async function sendAdminInviteEmail(email: string, inviteUrl: string, isExistingUser: boolean) {
  const { data, error } = await resend.emails.send({
    from: FROM_EMAIL,
    to: email,
    subject: 'You have been invited as an Administrator',
    html: `
      <div style="font-family: sans-serif; max-width: 580px; margin: auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 16px;">
        <h2 style="color: #111827; margin-bottom: 6px;">Welcome to the Admin Team!</h2>
        <p style="color: #4b5563; font-size: 14px; line-height: 1.6;">
          A Superadmin has granted you administrator access with pre-assigned facility workplaces and management permissions.
        </p>
        <div style="margin: 28px 0; text-align: center;">
          <a href="${inviteUrl}" style="padding: 12px 28px; background-color: #d6af55; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 14px; border-radius: 8px; display: inline-block;">
            ${isExistingUser ? 'Sign In to Admin Portal' : 'Activate Account & Set Password'}
          </a>
        </div>
      </div>
    `,
  });

  if (error) {
    console.error('Failed to send admin invite email via Resend:', error);
    throw new Error(`Invite email delivery failed: ${error.message}`);
  }

  return data;
}

export async function sendInvoiceEmail(email: string, order: any) {
  const orderLink = `${APP_URL}/orders/${order.id}`;
  const currency = order.currencyCode || 'NGN';
  const netAmount = order.netamount != null ? Number(order.netamount).toFixed(2) : 'Pending';
  const serviceTotal = order.totalserviceamount != null ? Number(order.totalserviceamount).toFixed(2) : '0.00';
  const pickFee = order.totalpickdeliveryfee != null ? Number(order.totalpickdeliveryfee).toFixed(2) : '0.00';
  const returnFee = order.totalreturndeliveryfee != null ? Number(order.totalreturndeliveryfee).toFixed(2) : '0.00';
  const discount = order.discountAmount != null ? Number(order.discountAmount).toFixed(2) : '0.00';

  const itemsHtml = (order.deliveryGroups || [])
    .flatMap((g: any) => g.subOrders || [])
    .map(
      (so: any) => `
      <tr>
        <td style="padding: 8px; border-bottom: 1px solid #eee;">${so.subOrderName || 'Item'}</td>
        <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: center;">${so.quantity}</td>
        <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: right;">${currency} ${
          so.finalPrice != null ? Number(so.finalPrice).toFixed(2) : 'Pending'
        }</td>
      </tr>`
    )
    .join('');

  const { data, error } = await resend.emails.send({
    from: FROM_EMAIL,
    to: email,
    subject: `Invoice for Order #${order.id.toUpperCase()}`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 12px;">
        <h2 style="color: #111827; margin-bottom: 4px;">Order Invoice</h2>
        <p style="color: #6b7280; font-size: 13px; margin-top: 0;">Order Reference: <strong>#${order.id.toUpperCase()}</strong></p>
        <p>Hello ${order.user?.name || 'Customer'},</p>
        <table style="width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 14px;">
          <thead>
            <tr style="background-color: #f9fafb; text-align: left;">
              <th style="padding: 8px; border-bottom: 2px solid #e5e7eb;">Item</th>
              <th style="padding: 8px; border-bottom: 2px solid #e5e7eb; text-align: center;">Qty</th>
              <th style="padding: 8px; border-bottom: 2px solid #e5e7eb; text-align: right;">Price</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
          </tbody>
        </table>

        <div style="margin-top: 20px; padding-top: 12px; border-top: 2px solid #e5e7eb; font-size: 14px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
            <span>Services Subtotal:</span> <strong>${currency} ${serviceTotal}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
            <span>Pickup Fee:</span> <strong>${currency} ${pickFee}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
            <span>Return Fee:</span> <strong>${currency} ${returnFee}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 6px; color: #16a34a;">
            <span>Discount:</span> <strong>-${currency} ${discount}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 12px; font-size: 18px;">
            <span><strong>Net Total Due:</strong></span> <strong>${currency} ${netAmount}</strong>
          </div>
        </div>

        <div style="margin-top: 24px; text-align: center;">
          <a href="${orderLink}" style="padding: 12px 24px; background-color: #d6af55; color: #ffffff; text-decoration: none; font-weight: bold; border-radius: 8px; display: inline-block;">
            View Order & Proceed to Payment
          </a>
        </div>
      </div>
    `,
  });

  if (error) {
    console.error('Failed to send invoice email via Resend:', error);
    throw new Error(`Invoice email delivery failed: ${error.message}`);
  }

  return data;
}

export async function sendCustomerNotificationEmail({
  email,
  customerName,
  title,
  message,
  orderId,
}: {
  email: string;
  customerName?: string | null;
  title: string;
  message: string;
  orderId?: string | null;
}) {
  const orderUrl = orderId ? `${APP_URL}/orders/${orderId}` : `${APP_URL}/orders`;

  const { data, error } = await resend.emails.send({
    from: FROM_EMAIL,
    to: email,
    subject: `[TT Laundry] ${title}`,
    html: `
      <div style="font-family: sans-serif; max-width: 580px; margin: auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 16px;">
        <h2 style="color: #111827; margin-bottom: 8px;">${title}</h2>
        <p style="color: #4b5563; font-size: 14px;">Hello ${customerName || 'Valued Customer'},</p>
        <div style="color: #374151; font-size: 14px; line-height: 1.6; background-color: #f9fafb; padding: 16px; border-radius: 8px; border-left: 4px solid #d6af55; margin: 16px 0;">
          ${message}
        </div>
        ${
          orderId
            ? `<div style="margin: 24px 0; text-align: center;">
                 <a href="${orderUrl}" style="padding: 12px 24px; background-color: #d6af55; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; border-radius: 8px; display: inline-block;">
                   View Order Details
                 </a>
               </div>`
            : ''
        }
      </div>
    `,
  });

  if (error) {
    console.error('Failed to send customer notification email via Resend:', error);
  }

  return data;
}

export async function sendAdminOrderEventEmail(params: {
  recipientEmail: string;
  adminName?: string | null;
  orderId: string;
  eventType: 'INITIATED' | 'PAID';
  isSpecialOrder?: boolean;
  formattedAmount?: string;
  customerName?: string | null;
  customerEmail?: string | null;
  facilityAddress?: string | null;
}) {
  const { recipientEmail, adminName, orderId, eventType, isSpecialOrder, formattedAmount, customerName, customerEmail, facilityAddress } = params;
  const adminOrderUrl = `${APP_URL}/admin/orders/${orderId}`;

  let subject = '';
  let headerBg = '#1e293b';
  let bannerHtml = '';

  if (eventType === 'INITIATED') {
    if (isSpecialOrder) {
      subject = `🚨 [RED ALERT] Special Order Pending Review #${orderId.toUpperCase()}`;
      headerBg = '#dc2626';
      bannerHtml = `
        <div style="background-color: #fef2f2; border: 2px solid #ef4444; border-radius: 10px; padding: 16px; margin: 18px 0; color: #991b1b;">
          <h3 style="margin: 0 0 6px 0; font-size: 15px;">⚠️ ACTION REQUIRED: Special Order Detected</h3>
          <p style="margin: 0; font-size: 13px; line-height: 1.5;">Requires manual price review before confirmation.</p>
        </div>
      `;
    } else {
      subject = `📦 [New Order] Order #${orderId.toUpperCase()} Received`;
      headerBg = '#0f172a';
    }
  } else if (eventType === 'PAID') {
    subject = `💰 [Payment Confirmed] Order #${orderId.toUpperCase()} Paid`;
    headerBg = '#059669';
  }

  const { data, error } = await resend.emails.send({
    from: FROM_EMAIL,
    to: recipientEmail,
    subject,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; background: #ffffff;">
        <div style="background-color: ${headerBg}; padding: 24px; color: #ffffff;">
          <h1 style="margin: 0; font-size: 20px;">${eventType === 'PAID' ? 'Payment Verified' : 'Order Alert'}</h1>
        </div>
        <div style="padding: 24px;">
          <p style="color: #475569; font-size: 14px;">Hello ${adminName || 'Admin'},</p>
          ${bannerHtml}
          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin: 20px 0;">
            <p><strong>Order ID:</strong> #${orderId.toUpperCase()}</p>
            <p><strong>Customer:</strong> ${customerName || 'Customer'} (${customerEmail || 'No email'})</p>
            <p><strong>Facility:</strong> ${facilityAddress || 'Company Center'}</p>
            <p><strong>Total:</strong> ${formattedAmount || 'Pending'}</p>
          </div>
          <div style="text-align: center; margin: 24px 0;">
            <a href="${adminOrderUrl}" style="background-color: #d6af55; color: #ffffff; padding: 14px 28px; border-radius: 10px; font-weight: 700; text-decoration: none; display: inline-block;">
              Open Order Workspace
            </a>
          </div>
        </div>
      </div>
    `,
  });

  if (error) {
    console.error(`Failed to send order alert email to [${recipientEmail}]:`, error);
  }

  return data;
}

export async function sendAdminComplaintEmail(params: {
  recipientEmail: string;
  adminName?: string | null;
  type: 'order' | 'general';
  orderId?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  subject: string;
  message: string;
  facilityAddress?: string | null;
}) {
  const { recipientEmail, adminName, type, orderId, customerName, customerEmail, customerPhone, subject, message, facilityAddress } = params;
  const isOrderIssue = type === 'order' && !!orderId;
  const adminOrderUrl = orderId ? `${APP_URL}/admin/orders/${orderId}` : null;
  const emailSubject = isOrderIssue
    ? `⚠️ [Order Complaint] #${orderId?.toUpperCase()}: ${subject}`
    : `📩 [General Inquiry / Feedback]: ${subject}`;

  const { data, error } = await resend.emails.send({
    from: FROM_EMAIL,
    to: recipientEmail,
    subject: emailSubject,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
        <div style="background-color: ${isOrderIssue ? '#b91c1c' : '#0f172a'}; padding: 22px 24px; color: #ffffff;">
          <h2 style="margin: 0; font-size: 18px;">${subject}</h2>
        </div>
        <div style="padding: 24px;">
          <p style="color: #475569; font-size: 14px;">Hello ${adminName || 'Admin'},</p>
          <p style="color: #334155; font-size: 14px;">Customer: <strong>${customerName}</strong> (${customerEmail})</p>
          ${customerPhone ? `<p style="color: #334155; font-size: 14px;">Phone: <strong>${customerPhone}</strong></p>` : ''}
          ${isOrderIssue ? `<p style="color: #334155; font-size: 14px;">Facility: <strong>${facilityAddress || 'Assigned Center'}</strong></p>` : ''}
          <div style="background-color: #fefce8; border-left: 4px solid #ca8a04; padding: 16px; margin: 18px 0; white-space: pre-wrap;">${message}</div>
          ${
            adminOrderUrl
              ? `<div style="text-align: center; margin: 24px 0;">
                   <a href="${adminOrderUrl}" style="background-color: #d6af55; color: #ffffff; padding: 12px 24px; border-radius: 8px; font-weight: bold; text-decoration: none; display: inline-block;">
                     Open Order
                   </a>
                 </div>`
              : ''
          }
        </div>
      </div>
    `,
  });

  if (error) {
    console.error(`Failed sending complaint email to [${recipientEmail}]:`, error);
  }

  return data;
}