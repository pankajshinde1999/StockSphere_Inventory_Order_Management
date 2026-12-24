import { AbstractControl, AsyncValidatorFn, ValidationErrors } from '@angular/forms';
import { Observable, catchError, map, of, switchMap, take, timer } from 'rxjs';

/**
 * Debounced async uniqueness check. `timer` is re-created on every value change and Angular
 * unsubscribes the previous validator run, so only the last keystroke hits the server.
 */
export function uniqueValidator(
  exists: (value: string) => Observable<boolean>,
  errorKey: string,
  debounceMs = 400,
): AsyncValidatorFn {
  return (control: AbstractControl): Observable<ValidationErrors | null> => {
    const value = String(control.value ?? '').trim();
    if (!value) return of(null);
    return timer(debounceMs).pipe(
      switchMap(() => exists(value)),
      map((taken) => (taken ? { [errorKey]: true } : null)),
      take(1),
      catchError(() => of(null)), // don't block the form if the check fails
    );
  };
}
