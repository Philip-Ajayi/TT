// app/api/auth/signup/admin/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hash, compare } from 'bcryptjs';
import { sendVerificationEmail, sendAdminApprovalRequestAlert } from '@/lib/email';
import { signupSchema } from '@/lib/utils/validation';
import { rateLimiter } from '@/lib/utils/rate-limit';
import { SUPERADMIN_EMAILS } from '@/lib/constants';
import { randomUUID } from 'crypto';

export async function POST(request: Request) {
  try {
    const ip = request.headers.get('x-forwarded-for') || '127.0.0.1';
    if (!rateLimiter(ip, 5, 60000)) {
      return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
    }

    const body = await request.json();
    const result = signupSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: 'Invalid input data', details: result.error.issues },
        { status: 400 }
      );
    }

    const email = result.data.email.trim().toLowerCase();
    const { password, name } = result.data as { password: string; name?: string };
    const isSuperAdminEmail = SUPERADMIN_EMAILS.includes(email);

    const existingUser = await prisma.user.findUnique({
      where: { email },
      include: { accounts: true },
    });

    if (existingUser) {
      // 1. Password verification safeguard
      // If user has a password, verify it before mutating role/account state!
      if (existingUser.password) {
        const isPasswordValid = await compare(password, existingUser.password);
        if (!isPasswordValid) {
          return NextResponse.json(
            { error: 'Account already exists. Invalid credentials supplied.' },
            { status: 401 }
          );
        }
      } else if (existingUser.accounts.length > 0) {
        // OAuth-only account: Cannot attach password via unauthenticated signup
        return NextResponse.json(
          { error: 'This account was registered using OAuth (e.g., Google). Please sign in with OAuth or use Password Reset.' },
          { status: 400 }
        );
      }

      // 2. Existing admins/superadmins
      if (['admin', 'superadmin'].includes(existingUser.role)) {
        if (!existingUser.emailVerified) {
          const token = randomUUID();
          await prisma.$transaction([
            prisma.verificationToken.deleteMany({ where: { identifier: email } }),
            prisma.verificationToken.create({
              data: {
                identifier: email,
                token,
                expires: new Date(Date.now() + 24 * 60 * 60 * 1000),
              },
            }),
          ]);

          await sendVerificationEmail(email, token);
          return NextResponse.json({ message: 'Already registered. Verification email resent.' }, { status: 200 });
        }

        if (!existingUser.adminApproved) {
          return NextResponse.json(
            { error: 'Your registration is already pending admin approval.' },
            { status: 400 }
          );
        }

        return NextResponse.json({ error: 'Email is already registered as an administrator.' }, { status: 400 });
      }

      // 3. Existing customer upgrading to admin
      const token = randomUUID();
      await prisma.$transaction([
        prisma.user.update({
          where: { id: existingUser.id },
          data: {
            role: isSuperAdminEmail ? 'superadmin' : 'admin',
            adminApproved: isSuperAdminEmail,
          },
        }),
        prisma.verificationToken.deleteMany({ where: { identifier: email } }),
        prisma.verificationToken.create({
          data: {
            identifier: email,
            token,
            expires: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        }),
      ]);

      if (!existingUser.emailVerified) {
        await sendVerificationEmail(email, token);
      }

      // Notify superadmins if manual approval is required
      if (!isSuperAdminEmail) {
        await notifySuperadmins(email, existingUser.name);
      }

      return NextResponse.json({
        message: isSuperAdminEmail
          ? 'Superadmin account activated.'
          : 'Role update requested. Please await administrator approval.',
      }, { status: 200 });
    }

    // 4. Brand new user registration
    const hashedPassword = await hash(password, 10);
    const finalRole = isSuperAdminEmail ? 'superadmin' : 'admin';
    const finalApproval = isSuperAdminEmail;
    const token = randomUUID();

    await prisma.$transaction(async (tx) => {
      await tx.user.create({
        data: {
          email,
          name,
          password: hashedPassword,
          role: finalRole,
          adminApproved: finalApproval,
        },
      });

      // Clear any prior dangling tokens for this email and insert new
      await tx.verificationToken.deleteMany({ where: { identifier: email } });
      await tx.verificationToken.create({
        data: {
          identifier: email,
          token,
          expires: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
    });

    await sendVerificationEmail(email, token);

    if (!finalApproval) {
      await notifySuperadmins(email, name);
    }

    return NextResponse.json({
      message: finalApproval
        ? 'Superadmin account created.'
        : 'Admin registration requested. Please verify your email and await approval.',
    }, { status: 201 });

  } catch (error) {
    console.error('Admin signup error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

/**
 * Helper to alert existing Superadmins about an approval request
 */
async function notifySuperadmins(applicantEmail: string, applicantName?: string | null) {
  try {
    const superadmins = await prisma.user.findMany({
      where: { role: 'superadmin' },
      select: { email: true },
    });

    // Combine database superadmins and environment constant superadmins
    const recipientEmails = Array.from(
      new Set([...superadmins.map((sa) => sa.email), ...SUPERADMIN_EMAILS])
    ).filter(Boolean);

    await sendAdminApprovalRequestAlert({
      applicantEmail,
      applicantName,
      recipientEmails,
    });
  } catch (err) {
    console.error('Failed to notify superadmins of new registration:', err);
  }
}