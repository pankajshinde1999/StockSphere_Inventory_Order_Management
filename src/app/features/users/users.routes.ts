import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';

/** Loaded only for ADMIN (canMatch on the parent route). */
export const USER_ROUTES: Routes = [
  { path: '', title: 'Users', loadComponent: () => import('./pages/user-list/user-list').then((m) => m.UserList) },
  { path: 'new', title: 'New user', canDeactivate: [unsavedChangesGuard], loadComponent: () => import('./pages/user-form/user-form').then((m) => m.UserForm) },
  { path: ':id', title: 'Edit user', canDeactivate: [unsavedChangesGuard], loadComponent: () => import('./pages/user-form/user-form').then((m) => m.UserForm) },
];
