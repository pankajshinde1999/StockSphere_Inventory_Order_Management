import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { roleGuard } from './core/guards/role.guard';
import { unsavedChangesGuard } from './core/guards/unsaved-changes.guard';
import { PERMISSIONS } from './core/models';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Sign in',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', title: 'Dashboard', loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard) },
      {
        path: 'products',
        data: { breadcrumb: 'Products' },
        loadChildren: () => import('./features/products/products.routes').then((m) => m.PRODUCT_ROUTES),
      },
      {
        path: 'categories',
        title: 'Categories',
        loadComponent: () => import('./features/categories/category-list/category-list').then((m) => m.CategoryList),
      },
      {
        path: 'suppliers',
        data: { breadcrumb: 'Suppliers', kind: 'supplier' },
        loadChildren: () => import('./features/parties/parties.routes').then((m) => m.SUPPLIER_ROUTES),
      },
      {
        path: 'customers',
        data: { breadcrumb: 'Customers', kind: 'customer' },
        loadChildren: () => import('./features/parties/parties.routes').then((m) => m.CUSTOMER_ROUTES),
      },
      {
        path: 'inventory',
        data: { breadcrumb: 'Inventory' },
        loadChildren: () => import('./features/inventory/inventory.routes').then((m) => m.INVENTORY_ROUTES),
      },
      {
        path: 'purchase-orders',
        data: { breadcrumb: 'Purchase orders' },
        loadChildren: () => import('./features/purchase-orders/po.routes').then((m) => m.PO_ROUTES),
      },
      {
        path: 'sales-orders',
        data: { breadcrumb: 'Sales orders' },
        loadChildren: () => import('./features/sales-orders/so.routes').then((m) => m.SO_ROUTES),
      },
      {
        path: 'users',
        // canMatch: non-admins never even download the users chunk
        canMatch: [roleGuard],
        data: { roles: PERMISSIONS.users, breadcrumb: 'Users' },
        loadChildren: () => import('./features/users/users.routes').then((m) => m.USER_ROUTES),
      },
      {
        path: 'audit-log',
        title: 'Audit log',
        canActivate: [roleGuard],
        data: { roles: PERMISSIONS.audit },
        loadComponent: () => import('./features/audit-log/audit-log').then((m) => m.AuditLogPage),
      },
      { path: 'settings', title: 'Profile & settings', canDeactivate: [unsavedChangesGuard], loadComponent: () => import('./features/settings/settings').then((m) => m.SettingsPage) },
      { path: 'forbidden', title: 'Access denied', loadComponent: () => import('./shared/components/forbidden/forbidden').then((m) => m.Forbidden) },
      { path: '**', title: 'Not found', loadComponent: () => import('./shared/components/not-found/not-found').then((m) => m.NotFound) },
    ],
  },
];
