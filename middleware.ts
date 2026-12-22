// middleware.ts
import NextAuth from 'next-auth';
import { NextResponse } from 'next/server';
import { authConfig } from '@/lib/auth.config';
import { AdminScope } from '@/lib/scopes';

const { auth } = NextAuth(authConfig);

const ROUTE_SCOPES: Record<string, AdminScope> = {
  '/admin/orders': 'orders:read',
  '/admin/cloth': 'catalog:manage',
  '/admin/currency': 'pricing:manage',
  '/admin/delivery': 'pricing:manage',
  '/admin/processing': 'pricing:manage',
  '/admin/discount': 'pricing:manage',
  '/admin/expenditure': 'analytics:read',
};

const SUPERADMIN_ONLY_PREFIXES = [
  '/admin/address',
  '/admin/management',
];

// Added '/admin/pending-approval' so it never triggers a redirect loop
const ADMIN_AUTH_PREFIXES = [
  '/admin/login',
  '/admin/signup',
  '/admin/register',
  '/admin/pending-approval',
];

const redirectToUnauthorized = (
  nextUrl: URL,
  currentPath: string,
  target: 'admin' | 'customer'
) => {
  const unauthUrl = new URL('/unauthorized', nextUrl);
  unauthUrl.searchParams.set('from', target);
  unauthUrl.searchParams.set('callbackUrl', `${currentPath}${nextUrl.search}`);
  return NextResponse.redirect(unauthUrl);
};

export default auth((req) => {
  const { nextUrl } = req;
  const currentPath = nextUrl.pathname;
  const user = req.auth?.user as any;
  const isAuthenticated = !!req.auth;
  const userRole: string = user?.role || 'customer';
  const isAdminApproved: boolean = user?.adminApproved ?? false;
  const userScopes: string[] = user?.scopes || [];

  const isAdminAuthRoute = ADMIN_AUTH_PREFIXES.some(
    (prefix) => currentPath === prefix || currentPath.startsWith(`${prefix}/`)
  );
  if (isAdminAuthRoute) {
    return NextResponse.next();
  }

  const isAdminRoute = currentPath === '/admin' || currentPath.startsWith('/admin/');
  const isCustomerProtectedRoute =
    currentPath.startsWith('/orders') ||
    currentPath.startsWith('/service') ||
    currentPath.startsWith('/profile');

  // 1. Unauthenticated users handling
  if (!isAuthenticated) {
    if (isAdminRoute) {
      const loginUrl = new URL('/admin/login', nextUrl);
      loginUrl.searchParams.set('callbackUrl', `${currentPath}${nextUrl.search}`);
      return NextResponse.redirect(loginUrl);
    }
    if (isCustomerProtectedRoute) {
      const loginUrl = new URL('/login', nextUrl);
      loginUrl.searchParams.set('callbackUrl', `${currentPath}${nextUrl.search}`);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  // 2. Admin area protection
  if (isAdminRoute) {
    // Regular customer trying to access /admin -> Send to unauthorized
    if (userRole !== 'admin' && userRole !== 'superadmin') {
      return redirectToUnauthorized(nextUrl, currentPath, 'admin');
    }

    // Superadmin has full access
    if (userRole === 'superadmin') {
      return NextResponse.next();
    }

    // Regular admin but NOT approved -> Send to Pending Approval screen
    if (!isAdminApproved) {
      return NextResponse.redirect(new URL('/admin/pending-approval', nextUrl));
    }

    // Check superadmin-only routes
    const isSuperAdminOnly = SUPERADMIN_ONLY_PREFIXES.some((prefix) =>
      currentPath.startsWith(prefix)
    );
    if (isSuperAdminOnly) {
      return redirectToUnauthorized(nextUrl, currentPath, 'admin');
    }

    // Allow core admin profile and dashboard
    if (currentPath === '/admin' || currentPath.startsWith('/admin/profile')) {
      return NextResponse.next();
    }

    // Check scope requirements for specific route
    for (const [routePrefix, requiredScope] of Object.entries(ROUTE_SCOPES)) {
      if (currentPath.startsWith(routePrefix)) {
        if (!userScopes.includes(requiredScope)) {
          return redirectToUnauthorized(nextUrl, currentPath, 'admin');
        }
        break;
      }
    }

    return NextResponse.next();
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$).*)',
  ],
};