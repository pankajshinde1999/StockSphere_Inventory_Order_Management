import { Provider } from '@angular/core';
import { MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';

/**
 * Datepicker providers. Registered on the lazily loaded Shell component (not in
 * app.config) so @angular/material/core stays out of the initial bundle (FR-40).
 * Datepickers are only used on routed pages inside the shell, never in dialogs.
 */
export const DATE_PROVIDERS: Provider[] = [
  provideNativeDateAdapter(),
  { provide: MAT_DATE_LOCALE, useValue: 'en-IN' },
];
