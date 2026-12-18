// middleware.ts
import NextAuth from 'next-auth';
import { NextResponse } from 'next/server';
import { authConfig } from '@/lib/auth.config';
import { AdminScope } from '@/lib/scopes';

const { auth } = NextAuth(authConfig);

// Map admin subroutes to their required scope
const ROUTE_SCOPES: Record<string, AdminScope> = {
  '/admin/orders': 'orders:read',
  '/admin/cloth': 'catalog:manage',
  '/admin/currency': 'pricing:manage',
  '/admin/delivery': 'pricing:manage',
  '/admin/processing': 'pricing:manage',
  '/admin/discount': 'pricing:manage',
  '/admin/expenditure': 'analytics:read',
};

// Routes that only superadmins may access
const SUPERADMIN_ONLY_PREFIXES = [
  '/admin/address',
  '/admin/management',
];

export default auth((req) => {
  const { nextUrl } = req;
  const currentPath = nextUrl.pathname;
  const user = req.auth?.user as any;
  const isAuthenticated = !!req.auth;
  const userRole: string = user?.role || 'customer';
  const isAdminApproved: boolean = user?.adminApproved ?? false;
  const userScopes: string[] = user?.scopes || [];

  const isAdminRoute = currentPath.startsWith('/admin');
  const isCustomerProtectedRoute =
    currentPath.startsWith('/orders') ||
    currentPath.startsWith('/service') ||
    currentPath.startsWith('/profile');

  // 1. Unauthenticated users handling
  if (!isAuthenticated) {
    if (isAdminRoute) {
      const loginUrl = new URL('/admin/login', nextUrl);
      loginUrl.searchParams.set('callbackUrl', currentPath);
      return NextResponse.redirect(loginUrl);
    }
    if (isCustomerProtectedRoute) {
      const loginUrl = new URL('/login', nextUrl);
      loginUrl.searchParams.set('callbackUrl', currentPath);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  // 2. Admin area protection
  if (isAdminRoute) {
    // Customers cannot access admin routes
    if (userRole !== 'admin' && userRole !== 'superadmin') {
      return NextResponse.redirect(new URL('/unauthorized', nextUrl));
    }

    // Superadmin has unrestricted access to all admin routes
    if (userRole === 'superadmin') {
      return NextResponse.next();
    }

    // For regular admins: check approval first
    if (!isAdminApproved) {
      return NextResponse.redirect(new URL('/unauthorized', nextUrl));
    }

    // Check superadmin-only routes
    const isSuperAdminOnly = SUPERADMIN_ONLY_PREFIXES.some((prefix) =>
      currentPath.startsWith(prefix)
    );
    if (isSuperAdminOnly) {
      return NextResponse.redirect(new URL('/unauthorized', nextUrl));
    }

    // Allow core admin profile and dashboard
    if (currentPath === '/admin' || currentPath.startsWith('/admin/profile')) {
      return NextResponse.next();
    }

    // Check scope requirements for specific route
    for (const [routePrefix, requiredScope] of Object.entries(ROUTE_SCOPES)) {
      if (currentPath.startsWith(routePrefix)) {
        if (!userScopes.includes(requiredScope)) {
          return NextResponse.redirect(new URL('/unauthorized', nextUrl));
        }
        break;
      }
    }

    return NextResponse.next();
  }

  // 3. Customer protected routes (accessible to any authenticated role)
  if (isCustomerProtectedRoute) {
    return NextResponse.next();
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$).*)',
  ],
};