import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/role.guard';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';
import { PERMISSIONS } from '../../core/models';
import { PartyKind } from './data/party.models';

/** Suppliers and customers share list/form components; `kind` route data switches the API and fields. */
function partyRoutes(kind: PartyKind): Routes {
  const label = kind === 'supplier' ? 'Supplier' : 'Customer';
  return [
    { path: '', title: `${label}s`, data: { kind }, loadComponent: () => import('./party-list/party-list').then((m) => m.PartyList) },
    {
      path: 'new',
      title: `New ${label.toLowerCase()}`,
      canActivate: [roleGuard],
      canDeactivate: [unsavedChangesGuard],
      data: { kind, roles: PERMISSIONS.partiesWrite },
      loadComponent: () => import('./party-form/party-form').then((m) => m.PartyForm),
    },
    {
      path: ':id',
      title: `${label} details`,
      canDeactivate: [unsavedChangesGuard],
      data: { kind },
      loadComponent: () => import('./party-form/party-form').then((m) => m.PartyForm),
    },
  ];
}

export const SUPPLIER_ROUTES = partyRoutes('supplier');
export const CUSTOMER_ROUTES = partyRoutes('customer');
