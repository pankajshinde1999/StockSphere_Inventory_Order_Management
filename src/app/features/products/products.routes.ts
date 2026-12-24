import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/role.guard';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';
import { PERMISSIONS } from '../../core/models';

export const PRODUCT_ROUTES: Routes = [
  { path: '', title: 'Products', loadComponent: () => import('./pages/product-list/product-list').then((m) => m.ProductList) },
  {
    path: 'new',
    title: 'New product',
    canActivate: [roleGuard],
    canDeactivate: [unsavedChangesGuard],
    data: { roles: PERMISSIONS.productsWrite },
    loadComponent: () => import('./pages/product-form/product-form').then((m) => m.ProductForm),
  },
  { path: ':id', title: 'Product details', loadComponent: () => import('./pages/product-detail/product-detail').then((m) => m.ProductDetail) },
  {
    path: ':id/edit',
    title: 'Edit product',
    canActivate: [roleGuard],
    canDeactivate: [unsavedChangesGuard],
    data: { roles: PERMISSIONS.productsWrite },
    loadComponent: () => import('./pages/product-form/product-form').then((m) => m.ProductForm),
  },
];
