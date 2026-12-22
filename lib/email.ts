// lib/email.ts
import { Resend } from 'resend';

// Initialize Resend with your API key from environment variables
const resend = new Resend(process.env.RESEND_API_KEY);

const FROM_EMAIL = process.env.FROM_EMAIL || 'onboarding@resend.dev';
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

export async function sendVerificationEmail(email: string, token: string) {
  const verificationLink = `${APP_URL}/api/auth/verify-email?token=${token}`;

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: email,
      subject: 'Verify your email address',
      html: `
        <h1>Welcome!</h1>
        <p>Please verify your email address by clicking the link below:</p>
        <a href="${verificationLink}" style="padding: 10px 20px; background-color: #0070f3; color: white; text-decoration: none; border-radius: 5px; display: inline-block;">Verify Email</a>
        <p>If the button doesn't work, copy and paste this URL into your browser:</p>
        <p>${verificationLink}</p>
      `,
    });
  } catch (error) {
    console.error('Failed to send verification email via Resend:', error);
    throw new Error('Email delivery failed');
  }
}

export async function sendPasswordResetEmail(email: string, token: string) {
  const resetLink = `${APP_URL}/reset-password?token=${token}`;

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: email,
      subject: 'Reset your password',
      html: `
        <h1>Password Reset Request</h1>
        <p>You requested to reset your password. Click the link below to proceed:</p>
        <a href="${resetLink}" style="padding: 10px 20px; background-color: #000000; color: white; text-decoration: none; border-radius: 5px; display: inline-block;">Reset Password</a>
        <p>This link will expire shortly. If you did not make this request, you can safely ignore this email.</p>
        <p>${resetLink}</p>
      `,
    });
  } catch (error) {
    console.error('Failed to send password reset email via Resend:', error);
    throw new Error('Email delivery failed');
  }
}

export async function sendAdminNotification(email: string, subject: string, html: string) {
  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: email,
      subject: `[Admin Alert] ${subject}`,
      html: html,
    });
  } catch (error) {
    console.error('Failed to send admin notification email via Resend:', error);
  }
}

export async function sendAdminInviteEmail(email: string, inviteUrl: string, isExistingUser: boolean) {
  try {
    await resend.emails.send({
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
          <p style="color: #6b7280; font-size: 12px; line-height: 1.5;">
            You can also sign in directly using <strong>Google Admin SSO</strong> using this email address.
          </p>
          <p style="font-size: 11px; color: #9ca3af; margin-top: 24px;">
            Link: ${inviteUrl}
          </p>
        </div>
      `,
    });
  } catch (error) {
    console.error('Failed to send admin invite email via Resend:', error);
    throw new Error('Invite email delivery failed');
  }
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

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: email,
      subject: `Invoice for Order #${order.id.toUpperCase()}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 12px;">
          <h2 style="color: #111827; margin-bottom: 4px;">Order Invoice</h2>
          <p style="color: #6b7280; font-size: 13px; margin-top: 0;">Order Reference: <strong>#${order.id.toUpperCase()}</strong></p>
          <p>Hello ${order.user?.name || 'Customer'},</p>
          <p>Your order has been reviewed and confirmed. Below is your itemized invoice summary:</p>
          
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
          
          <p style="font-size: 12px; color: #9ca3af; margin-top: 24px;">
            If the button doesn't work, open: ${orderLink}
          </p>
        </div>
      `,
    });
  } catch (error) {
    console.error('Failed to send invoice email via Resend:', error);
    throw new Error('Invoice email delivery failed');
  }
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

  try {
    await resend.emails.send({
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
              ? `
            <div style="margin: 24px 0; text-align: center;">
              <a href="${orderUrl}" style="padding: 12px 24px; background-color: #d6af55; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; border-radius: 8px; display: inline-block;">
                View Order Details
              </a>
            </div>
            `
              : ''
          }
          <p style="font-size: 11px; color: #9ca3af; margin-top: 24px;">
            You received this notification because of an update on your TT Laundry order.
          </p>
        </div>
      `,
    });
  } catch (error) {
    console.error('Failed to send customer notification email via Resend:', error);
  }
}

// 👇 NEW: Send Scoped Admin Order Alert Email (With Red Alert for Special Orders)
export async function sendAdminOrderEventEmail({
  recipientEmail,
  adminName,
  orderId,
  eventType,
  isSpecialOrder = false,
  formattedAmount,
  customerName,
  customerEmail,
  facilityAddress,
}: {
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
  const adminOrderUrl = `${APP_URL}/admin/orders/${orderId}`;

  // 1. Determine Subject & Theme Colors
  let subject = '';
  let headerBg = '#1e293b'; // Default Navy/Slate
  let bannerHtml = '';

  if (eventType === 'INITIATED') {
    if (isSpecialOrder) {
      subject = `🚨 [RED ALERT] Special Order Pending Review #${orderId.toUpperCase()}`;
      headerBg = '#dc2626'; // Vivid Red
      bannerHtml = `
        <div style="background-color: #fef2f2; border: 2px solid #ef4444; border-radius: 10px; padding: 16px; margin: 18px 0; color: #991b1b;">
          <h3 style="margin: 0 0 6px 0; font-size: 15px; display: flex; align-items: center; gap: 6px;">
            ⚠️ ACTION REQUIRED: Special Order Detected
          </h3>
          <p style="margin: 0; font-size: 13px; line-height: 1.5;">
            This order contains custom garments or unpriced partial services that require <strong>manual price review and validation</strong> before the order can be confirmed.
          </p>
        </div>
      `;
    } else {
      subject = `📦 [New Order] Order #${orderId.toUpperCase()} Received`;
      headerBg = '#0f172a';
      bannerHtml = `
        <div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px; margin: 16px 0; color: #334155; font-size: 13px;">
          A new customer order has been initiated and is awaiting staff confirmation.
        </div>
      `;
    }
  } else if (eventType === 'PAID') {
    subject = `💰 [Payment Confirmed] Order #${orderId.toUpperCase()} Paid`;
    headerBg = '#059669'; // Emerald Green
    bannerHtml = `
      <div style="background-color: #ecfdf5; border: 1px solid #10b981; border-radius: 10px; padding: 16px; margin: 16px 0; color: #065f46;">
        <h3 style="margin: 0 0 4px 0; font-size: 15px;">Payment Received Successfully</h3>
        <p style="margin: 0; font-size: 13px; line-height: 1.5;">
          The customer has completed payment. This order is ready to begin processing at your facility.
        </p>
      </div>
    `;
  }

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: auto; padding: 0; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; background: #ffffff;">
      <!-- Header Banner -->
      <div style="background-color: ${headerBg}; padding: 24px; text-align: left; color: #ffffff;">
        <span style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.5px; opacity: 0.85;">
          TT Laundry Operations Hub
        </span>
        <h1 style="margin: 6px 0 0 0; font-size: 20px; font-weight: 800;">
          ${eventType === 'PAID' ? 'Payment Verified' : (isSpecialOrder ? 'Special Order Alert' : 'New Order Notification')}
        </h1>
      </div>

      <!-- Main Content -->
      <div style="padding: 24px;">
        <p style="color: #475569; font-size: 14px; margin-top: 0;">
          Hello ${adminName || 'Admin Team Member'},
        </p>

        ${bannerHtml}

        <!-- Details Card -->
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin: 20px 0;">
          <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
            <tr>
              <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Order ID:</td>
              <td style="padding: 6px 0; font-family: monospace; font-weight: 800; color: #0f172a; text-align: right;">#${orderId.toUpperCase()}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Customer:</td>
              <td style="padding: 6px 0; font-weight: 600; color: #0f172a; text-align: right;">${customerName || 'Customer'} (${customerEmail || 'No email'})</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Assigned Facility:</td>
              <td style="padding: 6px 0; font-weight: 600; color: #0f172a; text-align: right;">${facilityAddress || 'Company Center'}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Order Net Amount:</td>
              <td style="padding: 6px 0; font-weight: 800; color: #d6af55; font-size: 14px; text-align: right;">${formattedAmount || 'Pending Review'}</td>
            </tr>
          </table>
        </div>

        <!-- Call to Action -->
        <div style="text-align: center; margin: 28px 0;">
          <a href="${adminOrderUrl}" style="background-color: ${isSpecialOrder && eventType === 'INITIATED' ? '#dc2626' : '#d6af55'}; color: #ffffff; padding: 14px 28px; border-radius: 10px; font-weight: 700; font-size: 14px; text-decoration: none; display: inline-block;">
            Open Order in Admin Workspace
          </a>
        </div>

        <p style="font-size: 11px; color: #94a3b8; text-align: center; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 16px;">
          You are receiving this operational alert because you are an authorized manager or superadmin assigned to this workplace hub.
        </p>
      </div>
    </div>
  `;

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: recipientEmail,
      subject,
      html,
    });
  } catch (error) {
    console.error(`Failed to send order alert email to admin [${recipientEmail}]:`, error);
  }
}


export async function sendAdminComplaintEmail({
  recipientEmail,
  adminName,
  type,
  orderId,
  customerName,
  customerEmail,
  customerPhone,
  subject,
  message,
  facilityAddress,
}: {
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
  const isOrderIssue = type === 'order' && !!orderId;
  const adminOrderUrl = orderId ? `${APP_URL}/admin/orders/${orderId}` : null;
  const emailSubject = isOrderIssue
    ? `⚠️ [Order Complaint] #${orderId?.toUpperCase()}: ${subject}`
    : `📩 [General Inquiry / Feedback]: ${subject}`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; background: #ffffff;">
      <!-- Header -->
      <div style="background-color: ${isOrderIssue ? '#b91c1c' : '#0f172a'}; padding: 22px 24px; color: #ffffff;">
        <span style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.5px; opacity: 0.85;">
          ${isOrderIssue ? 'Customer Order Complaint' : 'General Customer Complaint / Inquiry'}
        </span>
        <h2 style="margin: 6px 0 0 0; font-size: 18px; font-weight: 800;">
          ${subject}
        </h2>
      </div>

      <div style="padding: 24px;">
        <p style="color: #475569; font-size: 14px; margin-top: 0;">
          Hello ${adminName || 'Admin'},
        </p>
        <p style="color: #334155; font-size: 14px; line-height: 1.6;">
          A customer has submitted a ${isOrderIssue ? 'service complaint regarding a specific order' : 'general inquiry/complaint'}:
        </p>

        <!-- Details Card -->
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin: 18px 0;">
          <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
            <tr>
              <td style="padding: 5px 0; color: #64748b; font-weight: 600; width: 130px;">Customer Name:</td>
              <td style="padding: 5px 0; font-weight: 700; color: #0f172a;">${customerName}</td>
            </tr>
            <tr>
              <td style="padding: 5px 0; color: #64748b; font-weight: 600;">Customer Email:</td>
              <td style="padding: 5px 0; color: #0f172a;"><a href="mailto:${customerEmail}" style="color: #2563eb; text-decoration: none;">${customerEmail}</a></td>
            </tr>
            ${
              customerPhone
                ? `
            <tr>
              <td style="padding: 5px 0; color: #64748b; font-weight: 600;">Phone Number:</td>
              <td style="padding: 5px 0; color: #0f172a;">${customerPhone}</td>
            </tr>`
                : ''
            }
            ${
              isOrderIssue
                ? `
            <tr>
              <td style="padding: 5px 0; color: #64748b; font-weight: 600;">Order ID:</td>
              <td style="padding: 5px 0; font-family: monospace; font-weight: 800; color: #b91c1c;">#${orderId?.toUpperCase()}</td>
            </tr>
            <tr>
              <td style="padding: 5px 0; color: #64748b; font-weight: 600;">Facility Hub:</td>
              <td style="padding: 5px 0; color: #0f172a;">${facilityAddress || 'Assigned Center'}</td>
            </tr>`
                : ''
            }
          </table>
        </div>

        <!-- Customer Message Box -->
        <div style="background-color: #fefce8; border-left: 4px solid #ca8a04; border-radius: 4px; padding: 16px; margin: 18px 0;">
          <p style="margin: 0; font-size: 14px; line-height: 1.6; color: #713f12; white-space: pre-wrap;">
            ${message}
          </p>
        </div>

        <!-- Admin Action CTA -->
        ${
          adminOrderUrl
            ? `
        <div style="text-align: center; margin: 24px 0 16px 0;">
          <a href="${adminOrderUrl}" style="background-color: #d6af55; color: #ffffff; padding: 12px 24px; border-radius: 8px; font-weight: 700; font-size: 13px; text-decoration: none; display: inline-block;">
            Open Order #${orderId?.toUpperCase()} in Admin Portal
          </a>
        </div>
        `
            : ''
        }

        <p style="font-size: 11px; color: #94a3b8; text-align: center; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 14px;">
          ${
            isOrderIssue
              ? 'This notification was dispatched to superadmins and admins assigned to the order facility.'
              : 'This general notification was broadcast to all authorized administrators across all workplaces.'
          }
        </p>
      </div>
    </div>
  `;

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: recipientEmail,
      subject: emailSubject,
      html,
    });
  } catch (error) {
    console.error(`Failed sending complaint email to [${recipientEmail}]:`, error);
  }
}