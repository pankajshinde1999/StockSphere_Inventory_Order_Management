import { Injectable, Injector, inject } from '@angular/core';
import type { MatSnackBar, MatSnackBarConfig } from '@angular/material/snack-bar';

type Toast = { message: string; action?: string; config: MatSnackBarConfig };

/**
 * App-wide toast messages (spec §UX: success 3 s, error 6 s with "Dismiss").
 *
 * MatSnackBar is loaded with a dynamic import so the snackbar, overlay and button
 * code is not part of the initial bundle (FR-40). Messages raised before the module
 * has loaded are queued and shown in order.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly injector = inject(Injector);
  private snackBar?: MatSnackBar;
  private loading?: Promise<MatSnackBar>;

  success(message: string): void {
    this.show({ message, config: { duration: 3000, panelClass: 'snack-success' } });
  }

  error(message: string): void {
    this.show({
      message,
      action: 'Dismiss',
      config: { duration: 6000, panelClass: 'snack-error', politeness: 'assertive' },
    });
  }

  info(message: string): void {
    this.show({ message, config: { duration: 3000 } });
  }

  private show(toast: Toast): void {
    if (this.snackBar) {
      this.open(this.snackBar, toast);
      return;
    }
    this.load().then(
      (snackBar) => this.open(snackBar, toast),
      (err: unknown) => console.error('Could not load the snackbar module', err),
    );
  }

  private open(snackBar: MatSnackBar, { message, action, config }: Toast): void {
    snackBar.open(message, action, config);
  }

  private load(): Promise<MatSnackBar> {
    this.loading ??= import('@angular/material/snack-bar').then((m) => {
      this.snackBar = this.injector.get(m.MatSnackBar);
      return this.snackBar;
    });
    return this.loading;
  }
}
