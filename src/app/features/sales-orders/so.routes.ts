import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/role.guard';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';
import { PERMISSIONS } from '../../core/models';

export const SO_ROUTES: Routes = [
  { path: '', title: 'Sales orders', loadComponent: () => import('./pages/so-list/so-list').then((m) => m.SoList) },
  {
    path: 'new',
    title: 'New sales order',
    canActivate: [roleGuard],
    canDeactivate: [unsavedChangesGuard],
    data: { roles: PERMISSIONS.soCreate },
    loadComponent: () => import('./pages/so-form/so-form').then((m) => m.SoForm),
  },
  { path: ':id', title: 'Sales order', loadComponent: () => import('./pages/so-detail/so-detail').then((m) => m.SoDetail) },
  {
    path: ':id/edit',
    title: 'Edit sales order',
    canActivate: [roleGuard],
    canDeactivate: [unsavedChangesGuard],
    data: { roles: PERMISSIONS.soCreate },
    loadComponent: () => import('./pages/so-form/so-form').then((m) => m.SoForm),
  },
];
