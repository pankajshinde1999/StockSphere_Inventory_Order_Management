import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/role.guard';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';
import { PERMISSIONS } from '../../core/models';

export const PO_ROUTES: Routes = [
  { path: '', title: 'Purchase orders', loadComponent: () => import('./pages/po-list/po-list').then((m) => m.PoList) },
  {
    path: 'new',
    title: 'New purchase order',
    canActivate: [roleGuard],
    canDeactivate: [unsavedChangesGuard],
    data: { roles: PERMISSIONS.poCreate },
    loadComponent: () => import('./pages/po-form/po-form').then((m) => m.PoForm),
  },
  { path: ':id', title: 'Purchase order', loadComponent: () => import('./pages/po-detail/po-detail').then((m) => m.PoDetail) },
  {
    path: ':id/edit',
    title: 'Edit purchase order',
    canActivate: [roleGuard],
    canDeactivate: [unsavedChangesGuard],
    data: { roles: PERMISSIONS.poCreate },
    loadComponent: () => import('./pages/po-form/po-form').then((m) => m.PoForm),
  },
];
