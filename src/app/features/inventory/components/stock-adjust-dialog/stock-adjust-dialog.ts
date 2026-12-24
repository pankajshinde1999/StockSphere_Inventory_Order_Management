import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { finalize, startWith } from 'rxjs';
import { NotificationService } from '../../../../core/services/notification.service';
import { FieldError } from '../../../../shared/components/field-error/field-error';
import { EnumLabelPipe } from '../../../../shared/pipes/enum-label.pipe';
import { GroupErrorMatcher } from '../../../../shared/utils/group-error-matcher';
import { AppValidators } from '../../../../shared/validators/app-validators';
import { Product } from '../../../products/data/product.models';
import { ADJUSTMENT_REASONS, AdjustmentReason, StockRow, Warehouse, availableOf } from '../../data/inventory.models';
import { InventoryService } from '../../data/inventory.service';

export interface StockAdjustDialogData {
  product: Pick<Product, 'id' | 'sku' | 'name'>;
  stock: StockRow[];
  warehouses: Warehouse[];
  warehouseId?: number;
}

/** Manual stock adjustment (ADMIN/MANAGER). Closes with `true` after a successful save. */
@Component({
  selector: 'app-stock-adjust-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatProgressSpinnerModule, FieldError, EnumLabelPipe],
  templateUrl: './stock-adjust-dialog.html',
  styleUrl: './stock-adjust-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StockAdjustDialog {
  protected readonly data = inject<StockAdjustDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<StockAdjustDialog, boolean>);
  private readonly inventory = inject(InventoryService);
  private readonly notify = inject(NotificationService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly reasons = ADJUSTMENT_REASONS;
  protected readonly remarksMatcher = new GroupErrorMatcher(['remarksRequired']);
  protected readonly saving = signal(false);

  protected readonly form = this.fb.group(
    {
      warehouseId: this.fb.control<number | null>(this.data.warehouseId ?? this.data.stock[0]?.warehouseId ?? this.data.warehouses[0]?.id ?? null, Validators.required),
      quantity: this.fb.control<number | null>(null, [
        Validators.required,
        AppValidators.integer,
        AppValidators.nonZero,
        Validators.min(-100000),
        Validators.max(100000),
        (c: AbstractControl) => this.resultValidator(c),
      ]),
      reason: this.fb.control<AdjustmentReason | null>(null, Validators.required),
      remarks: this.fb.control('', Validators.maxLength(300)),
    },
    { validators: AppValidators.requiredWhen('reason', 'OTHER', 'remarks') },
  );

  private readonly value = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue())), { initialValue: this.form.getRawValue() });
  protected readonly row = computed(() => this.rowFor(this.value().warehouseId ?? null));
  protected readonly preview = computed(() => {
    const r = this.row();
    const qty = Number(this.value().quantity) || 0;
    const onHand = (r?.onHand ?? 0) + qty;
    return { onHand, available: onHand - (r?.reserved ?? 0) };
  });

  constructor() {
    // re-validate the quantity against the newly selected warehouse
    this.form.controls.warehouseId.valueChanges.subscribe(() => this.form.controls.quantity.updateValueAndValidity());
  }

  private rowFor(warehouseId: number | null): StockRow | undefined {
    return this.data.stock.find((s) => s.warehouseId === warehouseId);
  }

  /** BR-01: resulting on-hand cannot go negative and available cannot drop below zero. */
  private resultValidator(c: AbstractControl): ValidationErrors | null {
    if (c.value === null || c.value === '' || !this.form) return null;
    const r = this.rowFor(this.form.controls.warehouseId.value);
    const result = (r?.onHand ?? 0) + Number(c.value) - (r?.reserved ?? 0);
    return result < 0 ? { negativeResult: { result } } : null;
  }

  protected availableIn(warehouseId: number): number {
    return availableOf(this.rowFor(warehouseId));
  }

  save(): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.inventory
      .adjust({
        productId: this.data.product.id,
        warehouseId: Number(v.warehouseId),
        quantity: Number(v.quantity),
        reason: v.reason,
        remarks: v.remarks.trim() || null,
      })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          this.notify.success(`Stock adjusted for ${this.data.product.sku}`);
          this.ref.close(true);
        },
        error: () => undefined,
      });
  }
}
