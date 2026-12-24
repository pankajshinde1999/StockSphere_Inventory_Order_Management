import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { FieldError } from '../field-error/field-error';
import { AppValidators } from '../../validators/app-validators';

export interface ReasonDialogData {
  title: string;
  message?: string;
  label?: string;
  confirmText?: string;
  minLength?: number;
  destructive?: boolean;
}

/** Asks for a mandatory reason (reject PO, cancel SO, credit override). Closes with the reason or undefined. */
@Component({
  selector: 'app-reason-dialog',
  imports: [MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, ReactiveFormsModule, FieldError],
  templateUrl: './reason-dialog.html',
  styleUrl: './reason-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReasonDialog {
  protected readonly data = inject<ReasonDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ReasonDialog, string>);
  protected readonly minLength = this.data.minLength ?? 10;
  protected readonly reason = inject(NonNullableFormBuilder).control('', [
    Validators.required,
    AppValidators.notBlank,
    Validators.minLength(this.minLength),
    Validators.maxLength(500),
  ]);

  submit(): void {
    if (this.reason.invalid) {
      this.reason.markAsTouched();
      return;
    }
    this.ref.close(this.reason.value.trim());
  }
}
