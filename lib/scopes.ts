// lib/scopes.ts
export const SCOPES = {
    'orders:read': { label: 'View Orders', description: 'View workplace orders', group: 'Orders' },
    'orders:edit': { label: 'Edit Orders', description: 'Edit items, currency, and discounts on orders', group: 'Orders' },
    'orders:update_status': { label: 'Update Order Status', description: 'Advance or revert order/item statuses', group: 'Orders' },
    'orders:invoice': { label: 'Issue Invoices', description: 'Toggle invoice issued status on orders', group: 'Orders' },
    'catalog:manage': { label: 'Manage Catalog', description: 'Create, edit, delete clothes, variants, partial services, and upload catalog images', group: 'Catalog & Pricing' },
    'pricing:manage': { label: 'Manage Pricing & Rules', description: 'Manage processing rules, currencies, discounts, and delivery setups', group: 'Catalog & Pricing' },
    'notifications:read': { label: 'Company Notifications', description: 'View and mark workplace notifications as read', group: 'Operations' },
    'analytics:read': { label: 'View Analytics & Dashboards', description: 'Access financial overview, spread, and customer analytics', group: 'Reporting' },
    'logs:read': { label: 'View Admin Logs', description: 'Inspect order admin audit logs', group: 'Reporting' },
  } as const;
  
  export type AdminScope = keyof typeof SCOPES;
  export const ALL_SCOPES = Object.keys(SCOPES) as AdminScope[];
  
  export function hasRequiredScopes(
    userRole: string,
    userScopes: string[] = [],
    requiredScopes: AdminScope[] = [],
    requireAll = true
  ): boolean {
    if (userRole === 'superadmin') return true;
    if (userRole !== 'admin') return false;
    if (requiredScopes.length === 0) return true;
  
    return requireAll
      ? requiredScopes.every((scope) => userScopes.includes(scope))
      : requiredScopes.some((scope) => userScopes.includes(scope));
  }