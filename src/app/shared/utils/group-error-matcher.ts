import { AbstractControl, FormGroupDirective, NgForm } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';

/**
 * Shows a field in error state when its own validators fail OR when one of the listed
 * group-level (cross-field) errors is present on its parent group.
 */
export class GroupErrorMatcher implements ErrorStateMatcher {
  constructor(private readonly keys: readonly string[]) {}

  isErrorState(control: AbstractControl | null, form: FormGroupDirective | NgForm | null): boolean {
    if (!control) return false;
    const shown = control.touched || !!form?.submitted;
    const parent = control.parent;
    const groupErr = !!parent && this.keys.some((k) => parent.hasError(k));
    return shown && (control.invalid || groupErr);
  }
}
