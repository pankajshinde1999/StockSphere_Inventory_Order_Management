import { PERMISSIONS, ROLES, Role } from '../core/models';

export interface NavItem {
  label: string;
  icon: string;
  link: string;
  roles: readonly Role[];
  section?: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Dashboard', icon: 'dashboard', link: '/dashboard', roles: ROLES },
  { label: 'Products', icon: 'inventory_2', link: '/products', roles: ROLES, section: 'Catalog' },
  { label: 'Categories', icon: 'category', link: '/categories', roles: ROLES, section: 'Catalog' },
  { label: 'Suppliers', icon: 'local_shipping', link: '/suppliers', roles: ROLES, section: 'Partners' },
  { label: 'Customers', icon: 'storefront', link: '/customers', roles: ROLES, section: 'Partners' },
  { label: 'Stock', icon: 'warehouse', link: '/inventory/stock', roles: ROLES, section: 'Inventory' },
  { label: 'Stock movements', icon: 'swap_horiz', link: '/inventory/movements', roles: ROLES, section: 'Inventory' },
  { label: 'Warehouses', icon: 'apartment', link: '/inventory/warehouses', roles: ROLES, section: 'Inventory' },
  { label: 'Purchase orders', icon: 'shopping_cart', link: '/purchase-orders', roles: ROLES, section: 'Orders' },
  { label: 'Sales orders', icon: 'receipt_long', link: '/sales-orders', roles: ROLES, section: 'Orders' },
  { label: 'Users', icon: 'manage_accounts', link: '/users', roles: PERMISSIONS.users, section: 'Admin' },
  { label: 'Audit log', icon: 'history', link: '/audit-log', roles: PERMISSIONS.audit, section: 'Admin' },
  { label: 'Settings', icon: 'settings', link: '/settings', roles: ROLES, section: 'Admin' },
];
