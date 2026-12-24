import { Injector, inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { from, map, switchMap } from 'rxjs';
import type { ConfirmDialogData } from '../../shared/components/confirm-dialog/confirm-dialog';

export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/**
 * Asks for confirmation before leaving a form with unsaved changes.
 * The dialog code is imported on demand to keep it out of the initial bundle (FR-40).
 */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) => {
  if (!component?.hasUnsavedChanges()) return true;
  const injector = inject(Injector);
  const data: ConfirmDialogData = {
    title: 'Discard changes?',
    message: 'You have unsaved changes. If you leave this page they will be lost.',
    confirmText: 'Discard',
    cancelText: 'Stay',
    destructive: true,
  };
  return from(
    Promise.all([
      import('@angular/material/dialog'),
      import('../../shared/components/confirm-dialog/confirm-dialog'),
    ]),
  ).pipe(
    switchMap(([dialogModule, confirmModule]) =>
      injector
        .get(dialogModule.MatDialog)
        .open(confirmModule.ConfirmDialog, { data, width: '420px' })
        .afterClosed(),
    ),
    map((ok) => ok === true),
  );
};
