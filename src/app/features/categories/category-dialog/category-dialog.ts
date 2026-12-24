import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { finalize } from 'rxjs';
import { NotificationService } from '../../../core/services/notification.service';
import { FieldError } from '../../../shared/components/field-error/field-error';
import { applyServerErrors } from '../../../shared/utils/form-errors.util';
import { AppValidators } from '../../../shared/validators/app-validators';
import { CategoryApi } from '../data/category.api';
import { Category } from '../data/category.models';

/** Create / edit a category in a dialog (§4.4). Closes with the saved category. */
@Component({
  selector: 'app-category-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatProgressSpinnerModule, FieldError],
  templateUrl: './category-dialog.html',
  styleUrl: './category-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryDialog {
  protected readonly data = inject<Category | null>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<CategoryDialog, Category>);
  private readonly api = inject(CategoryApi);
  private readonly notify = inject(NotificationService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly saving = signal(false);
  protected readonly form = this.fb.group({
    name: [this.data?.name ?? '', [Validators.required, AppValidators.notBlank, Validators.minLength(2), Validators.maxLength(60)]],
    code: [this.data?.code ?? '', [Validators.required, Validators.pattern(/^[A-Z]{2,5}$/)]],
    description: [this.data?.description ?? '', Validators.maxLength(200)],
  });

  protected upperCode(): void {
    const c = this.form.controls.code;
    c.setValue(c.value.toUpperCase().trim());
  }

  save(): void {
    if (this.saving()) return;
    this.upperCode();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const body = { name: v.name.trim(), code: v.code, description: v.description.trim() };
    const req$ = this.data ? this.api.update(this.data.id, { ...body, createdAt: this.data.createdAt, createdBy: this.data.createdBy }) : this.api.create(body);
    this.saving.set(true);
    req$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (c) => {
        this.notify.success(this.data ? `Category ${c.name} updated` : `Category ${c.name} created`);
        this.ref.close(c);
      },
      error: (err: unknown) => applyServerErrors(this.form, err),
    });
  }
}
