// lib/auth.ts
import NextAuth from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import CredentialsProvider from 'next-auth/providers/credentials';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { compare } from 'bcryptjs';
import { randomUUID } from 'crypto';
import { cookies } from 'next/headers';

import { authConfig, type ExtendedUser } from './auth.config';
import { prisma } from './prisma';
import { SUPERADMIN_EMAILS } from './constants';
import { rateLimiter } from './utils/rate-limit';
import { sendVerificationEmail } from './email';

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma as any) as any,
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      profile(profile) {
        const email = profile.email.trim().toLowerCase();
        const isSuperAdmin = SUPERADMIN_EMAILS.includes(email);

        return {
          id: profile.sub,
          name: profile.name,
          email,
          image: profile.picture,
          role: isSuperAdmin ? 'superadmin' : 'customer',
          adminApproved: isSuperAdmin,
        };
      },
    }),
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const email = (credentials?.email as string | undefined)?.trim().toLowerCase();
        const password = credentials?.password as string | undefined;

        if (!email || !password) {
          throw new Error('Email and password are required.');
        }

        if (!rateLimiter(`login:${email}`, 5, 60000)) {
          throw new Error('Too many login attempts. Please wait a minute.');
        }

        const user = await prisma.user.findUnique({
          where: { email },
          include: { accounts: true },
        });

        if (!user) {
          throw new Error('Invalid email or password.');
        }

        if (!user.password && user.accounts.length > 0) {
          throw new Error('This account is registered via Google. Please sign in with Gmail instead.');
        }

        const isValidPassword = await compare(password, user.password || '');
        if (!isValidPassword) {
          throw new Error('Invalid email or password.');
        }

        const hasGmail = user.accounts.some((acc) => acc.provider === 'google');
        if (!hasGmail && !user.emailVerified) {
          const token = randomUUID();
          await prisma.verificationToken.upsert({
            where: { identifier_token: { identifier: email, token } },
            update: { expires: new Date(Date.now() + 24 * 60 * 60 * 1000) },
            create: { identifier: email, token, expires: new Date(Date.now() + 24 * 60 * 60 * 1000) },
          });
          await sendVerificationEmail(email, token);
          throw new Error('Your email is not verified. A verification link has been resent.');
        }

        // Return user regardless of admin approval so middleware sends them to /admin/pending-approval
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
          role: user.role,
          adminApproved: user.adminApproved,
          scopes: user.scopes,
        };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account }: any) {
      if (account?.provider === 'credentials') {
        return true;
      }

      if (account?.provider === 'google' && user.email) {
        const email = user.email.trim().toLowerCase();
        if (!rateLimiter(`oauth:${email}`, 5, 60000)) {
          return false;
        }
      }

      // Allow OAuth creation to succeed in PrismaAdapter
      return true;
    },
    async jwt({ token }: any) {
      if (token.email) {
        const email = token.email.trim().toLowerCase();
        const isSuperAdminEmail = SUPERADMIN_EMAILS.includes(email);

        // Check if user initiated login/signup from an admin portal
        const cookieStore = await cookies();
        const adminIntent = cookieStore.get('admin_intent')?.value === 'true';
        const callbackUrl =
          cookieStore.get('authjs.callback-url')?.value ||
          cookieStore.get('__Secure-authjs.callback-url')?.value ||
          cookieStore.get('next-auth.callback-url')?.value ||
          cookieStore.get('__Secure-next-auth.callback-url')?.value ||
          '';
        const isAdminTarget = adminIntent || callbackUrl.includes('/admin');

        let dbUser = await prisma.user.findUnique({
          where: { email },
        });

        if (dbUser) {
          let updatedRole = dbUser.role;
          let updatedApproval = dbUser.adminApproved;

          if (isSuperAdminEmail) {
            updatedRole = 'superadmin';
            updatedApproval = true;
          } else if (isAdminTarget && dbUser.role === 'customer') {
            // Converts both brand-new Google users and existing customer accounts to admin awaiting approval
            updatedRole = 'admin';
            updatedApproval = false;
          }

          if (updatedRole !== dbUser.role || updatedApproval !== dbUser.adminApproved) {
            dbUser = await prisma.user.update({
              where: { id: dbUser.id },
              data: { role: updatedRole, adminApproved: updatedApproval },
            });
          }

          token.role = dbUser.role;
          token.adminApproved = dbUser.adminApproved;
          token.scopes = dbUser.scopes;
        }
      }
      return token;
    },
    async session({ session, token }: any) {
      if (session.user && token) {
        session.user.id = token.sub;
        session.user.role = token.role;
        session.user.adminApproved = token.adminApproved;
        session.user.scopes = token.scopes;
      }
      return session;
    },
  },
});