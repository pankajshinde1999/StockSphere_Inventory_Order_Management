import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl } from '@angular/forms';

/**
 * FR-24: maps server validation errors back to form controls.
 *  - 409 `{ field, message }` -> that control gets `{ server: message }`
 *  - 422 `{ errors: { 'a.b': msg } }` -> each control path gets `{ server: msg }`
 * Returns true when at least one control was flagged.
 */
export function applyServerErrors(form: AbstractControl, err: unknown): boolean {
  if (!(err instanceof HttpErrorResponse)) return false;
  const body: unknown = err.error;
  if (!body || typeof body !== 'object') return false;
  let applied = false;
  const set = (path: string, message: unknown) => {
    const ctrl = form.get(path);
    if (ctrl && typeof message === 'string') {
      ctrl.setErrors({ ...(ctrl.errors ?? {}), server: message });
      ctrl.markAsTouched();
      applied = true;
    }
  };
  if (err.status === 409 && 'field' in body && typeof body.field === 'string') {
    set(body.field, 'message' in body ? body.message : 'Already exists');
  }
  if (err.status === 422 && 'errors' in body && body.errors && typeof body.errors === 'object') {
    Object.entries(body.errors as Record<string, unknown>).forEach(([path, msg]) => set(path, msg));
  }
  return applied;
}
