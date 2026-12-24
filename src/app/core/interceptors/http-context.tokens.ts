import { HttpContextToken } from '@angular/common/http';

/** Set to true to keep a request from driving the global progress bar. */
export const SKIP_LOADER = new HttpContextToken<boolean>(() => false);
/** Set to true when the caller shows its own error UI (e.g. login form, dashboard widgets). */
export const SKIP_ERROR_TOAST = new HttpContextToken<boolean>(() => false);
