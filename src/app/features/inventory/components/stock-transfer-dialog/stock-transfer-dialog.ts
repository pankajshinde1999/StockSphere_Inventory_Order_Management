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
import { GroupErrorMatcher } from '../../../../shared/utils/group-error-matcher';
import { AppValidators } from '../../../../shared/validators/app-validators';
import { Product } from '../../../products/data/product.models';
import { StockRow, Warehouse, availableOf } from '../../data/inventory.models';
import { InventoryService } from '../../data/inventory.service';

export interface StockTransferDialogData {
  product: Pick<Product, 'id' | 'sku' | 'name'>;
  stock: StockRow[];
  warehouses: Warehouse[];
  fromWarehouseId?: number;
}

/** Transfer between warehouses: creates TRANSFER_OUT + TRANSFER_IN movements. */
@Component({
  selector: 'app-stock-transfer-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatProgressSpinnerModule, FieldError],
  templateUrl: './stock-transfer-dialog.html',
  styleUrl: './stock-transfer-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StockTransferDialog {
  protected readonly data = inject<StockTransferDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<StockTransferDialog, boolean>);
  private readonly inventory = inject(InventoryService);
  private readonly notify = inject(NotificationService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly saving = signal(false);
  protected readonly sameMatcher = new GroupErrorMatcher(['sameWarehouse']);

  private readonly defaultFrom =
    this.data.fromWarehouseId ?? [...this.data.stock].sort((a, b) => availableOf(b) - availableOf(a))[0]?.warehouseId ?? null;

  protected readonly form = this.fb.group(
    {
      fromWarehouseId: this.fb.control<number | null>(this.defaultFrom, Validators.required),
      toWarehouseId: this.fb.control<number | null>(this.data.warehouses.find((w) => w.id !== this.defaultFrom)?.id ?? null, Validators.required),
      quantity: this.fb.control<number | null>(null, [
        Validators.required,
        AppValidators.integer,
        Validators.min(1),
        (c: AbstractControl) => this.availableValidator(c),
      ]),
      remarks: this.fb.control('', Validators.maxLength(300)),
    },
    { validators: AppValidators.different('fromWarehouseId', 'toWarehouseId', 'sameWarehouse') },
  );

  private readonly value = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue())), { initialValue: this.form.getRawValue() });
  protected readonly fromAvailable = computed(() => this.availableIn(this.value().fromWarehouseId ?? null));

  constructor() {
    this.form.controls.fromWarehouseId.valueChanges.subscribe(() => this.form.controls.quantity.updateValueAndValidity());
  }

  protected availableIn(warehouseId: number | null): number {
    return availableOf(this.data.stock.find((s) => s.warehouseId === warehouseId));
  }

  private availableValidator(c: AbstractControl): ValidationErrors | null {
    if (c.value === null || c.value === '' || !this.form) return null;
    const available = this.availableIn(this.form.controls.fromWarehouseId.value);
    return Number(c.value) > available ? { exceedsAvailable: { available } } : null;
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
      .transfer({
        productId: this.data.product.id,
        fromWarehouseId: Number(v.fromWarehouseId),
        toWarehouseId: Number(v.toWarehouseId),
        quantity: Number(v.quantity),
        remarks: v.remarks.trim() || null,
      })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          this.notify.success(`Transferred ${v.quantity} × ${this.data.product.sku}`);
          this.ref.close(true);
        },
        error: () => undefined,
      });
  }
}
