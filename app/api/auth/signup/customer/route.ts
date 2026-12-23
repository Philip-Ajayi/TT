// app/api/auth/signup/customer/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hash } from 'bcryptjs';
import { sendVerificationEmail } from '@/lib/email';
import { signupSchema } from '@/lib/utils/validation';
import { rateLimiter } from '@/lib/utils/rate-limit';
import { randomUUID } from 'crypto';

export async function POST(request: Request) {
  try {
    // 1. Rate Limiting by IP
    const ip = request.headers.get('x-forwarded-for') || '127.0.0.1';
    if (!rateLimiter(ip, 5, 60000)) {
      return NextResponse.json(
        { error: 'Too many requests. Please slow down.' },
        { status: 429 }
      );
    }

    // 2. Parse & Validate Request Body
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

    // 3. Check for existing user
    const existingUser = await prisma.user.findUnique({
      where: { email },
      include: { accounts: true },
    });

    if (existingUser) {
      // Case A: User signed up via OAuth (Google) and has no password yet
      if (existingUser.accounts.length > 0 && !existingUser.password) {
        return NextResponse.json(
          {
            error:
              'An account with this email was registered using Google/OAuth. Please sign in with OAuth or use "Forgot Password" to set a password.',
          },
          { status: 409 }
        );
      }

      // Case B: Existing user whose email is not yet verified -> Resend verification
      if (!existingUser.emailVerified) {
        const token = randomUUID();
        const expires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

        await prisma.$transaction([
          prisma.verificationToken.deleteMany({ where: { identifier: email } }),
          prisma.verificationToken.create({
            data: { identifier: email, token, expires },
          }),
        ]);

        await sendVerificationEmail(email, token);

        return NextResponse.json(
          { message: 'Already registered. A new verification link has been sent to your email.' },
          { status: 200 }
        );
      }

      // Case C: Fully verified existing account
      return NextResponse.json(
        { error: 'An account with this email address already exists.' },
        { status: 409 }
      );
    }

    // 4. Create New Customer
    const hashedPassword = await hash(password, 10);
    const token = randomUUID();
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma.$transaction(async (tx) => {
      await tx.user.create({
        data: {
          email,
          name: name?.trim() || null,
          password: hashedPassword,
          role: 'customer',
          adminApproved: true, // Customers do not require manual admin approval
        },
      });

      // Clear any dangling verification tokens for this identifier and insert new
      await tx.verificationToken.deleteMany({ where: { identifier: email } });
      await tx.verificationToken.create({
        data: {
          identifier: email,
          token,
          expires,
        },
      });
    });

    await sendVerificationEmail(email, token);

    return NextResponse.json(
      { message: 'Account created successfully. Please check your email to verify your address.' },
      { status: 201 }
    );
  } catch (error) {
    console.error('Customer signup error:', error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}