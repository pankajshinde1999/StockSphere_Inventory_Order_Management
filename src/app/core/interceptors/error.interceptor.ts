import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { NotificationService } from '../services/notification.service';
import { SKIP_ERROR_TOAST } from './http-context.tokens';

export function serverMessage(err: HttpErrorResponse): string | undefined {
  const body: unknown = err.error;
  if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string') return body.message;
  return undefined;
}

/** Maps HTTP status codes to user-friendly messages (FR-31). */
export function errorMessageFor(err: HttpErrorResponse): string {
  const serverMsg = serverMessage(err);
  const messages: Record<number, string> = {
    0: 'Cannot reach the server. Is the API running?',
    400: serverMsg ?? 'Invalid request',
    401: 'Your session has expired. Please sign in again.',
    403: serverMsg ?? 'You do not have permission to perform this action',
    404: 'The requested record was not found',
    409: serverMsg ?? 'This record conflicts with existing data',
    422: serverMsg ?? 'Please fix the highlighted fields',
    500: 'Something went wrong on the server. Please try again.',
  };
  return messages[err.status] ?? serverMsg ?? `Unexpected error (${err.status})`;
}

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const notify = inject(NotificationService);
  const auth = inject(AuthService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse)) return throwError(() => err);

      if (err.status === 401 && !req.url.endsWith('/auth/login')) {
        notify.error(errorMessageFor(err));
        auth.logout({ reason: 'expired', returnUrl: router.url });
      } else if (!req.context.get(SKIP_ERROR_TOAST)) {
        notify.error(errorMessageFor(err));
      }
      return throwError(() => err); // callers map 409/422 to form fields
    }),
  );
};
