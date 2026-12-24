import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { finalize, map, startWith } from 'rxjs';
import { NotificationService } from '../../../../core/services/notification.service';
import { FieldError } from '../../../../shared/components/field-error/field-error';
import { AppValidators } from '../../../../shared/validators/app-validators';
import { PoWorkflowService } from '../../data/po-workflow.service';
import { PoLine, PurchaseOrder, pendingQty } from '../../data/po.models';

const maxPending =
  (max: number) =>
  (c: AbstractControl): ValidationErrors | null =>
    Number(c.value) > max ? { exceedsPending: { max } } : null;

/** Goods Receipt Note: receive partial quantities per line (BR-06). Closes with the updated PO. */
@Component({
  selector: 'app-grn-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatProgressSpinnerModule, FieldError],
  templateUrl: './grn-dialog.html',
  styleUrl: './grn-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GrnDialog {
  protected readonly po = inject<PurchaseOrder>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<GrnDialog, PurchaseOrder>);
  private readonly workflow = inject(PoWorkflowService);
  private readonly notify = inject(NotificationService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly pending = pendingQty;
  protected readonly lines: PoLine[] = this.po.items;
  protected readonly qty = this.fb.array<FormControl<number | null>>(
    this.lines.map((l) =>
      this.fb.control<number | null>(0, [Validators.required, Validators.min(0), AppValidators.integer, maxPending(pendingQty(l))]),
    ),
  );
  protected readonly saving = signal(false);
  private readonly values = toSignal(this.qty.valueChanges.pipe(startWith(this.qty.getRawValue()), map(() => this.qty.getRawValue())), {
    initialValue: this.qty.getRawValue(),
  });
  protected readonly totalNow = computed(() => this.values().reduce<number>((t, v) => t + (Number(v) || 0), 0));

  receiveAll(): void {
    this.lines.forEach((l, i) => this.qty.at(i).setValue(pendingQty(l)));
  }

  save(): void {
    if (this.saving()) return;
    if (this.qty.invalid) {
      this.qty.markAllAsTouched();
      return;
    }
    if (this.totalNow() <= 0) {
      this.notify.error('Enter a quantity for at least one line.');
      return;
    }
    const received: Record<number, number> = {};
    this.lines.forEach((l, i) => (received[l.lineNo] = Number(this.qty.at(i).value) || 0));
    this.saving.set(true);
    this.workflow
      .receive(this.po, received)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (po) => {
          this.notify.success(`Goods received for ${po.poNumber} — status ${po.status.replace('_', ' ').toLowerCase()}`);
          this.ref.close(po);
        },
        error: () => undefined,
      });
  }
}
