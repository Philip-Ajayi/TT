// lib/email.ts
import { Resend } from 'resend';

// Initialize Resend with your API key from environment variables
const resend = new Resend(process.env.RESEND_API_KEY);

// Use a verified domain in production, or Resend's default testing address in staging/dev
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

// 👇 NEW: Send Order Invoice Email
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