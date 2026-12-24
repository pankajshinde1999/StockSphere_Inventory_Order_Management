import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Observable, catchError, finalize, map, of, startWith, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { HasUnsavedChanges } from '../../../../core/guards/unsaved-changes.guard';
import { NotificationService } from '../../../../core/services/notification.service';
import { SettingsService } from '../../../../core/services/settings.service';
import { FieldError } from '../../../../shared/components/field-error/field-error';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { InrPipe } from '../../../../shared/pipes/inr.pipe';
import { fromIsoDate, startOfToday, toIsoDate } from '../../../../shared/utils/date.util';
import { applyServerErrors } from '../../../../shared/utils/form-errors.util';
import { calculateTotals, lineTaxable, round2, taxTypeFor } from '../../../../shared/utils/gst.util';
import { AppValidators } from '../../../../shared/validators/app-validators';
import { WarehouseApi } from '../../../inventory/data/inventory.api';
import { Warehouse } from '../../../inventory/data/inventory.models';
import { SupplierApi } from '../../../parties/data/party.api';
import { Supplier } from '../../../parties/data/party.models';
import { ProductAutocomplete } from '../../../products/components/product-autocomplete/product-autocomplete';
import { GST_RATES, Product } from '../../../products/data/product.models';
import { PurchaseOrderApi } from '../../data/po.api';
import { PoInput, PoLine, PurchaseOrder } from '../../data/po.models';

interface PoLineForm {
  productId: FormControl<number | null>;
  productName: FormControl<string>;
  sku: FormControl<string>;
  quantity: FormControl<number | null>;
  unitCost: FormControl<number | null>;
  gstRate: FormControl<number>;
}

/** PO create / edit (DRAFT only) with a dynamic FormArray of lines and live GST totals. */
@Component({
  selector: 'app-po-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
    FieldError,
    PageHeader,
    InrPipe,
    ProductAutocomplete,
  ],
  templateUrl: './po-form.html',
  styleUrl: './po-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PoForm implements HasUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(PurchaseOrderApi);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);
  private readonly auth = inject(AuthService);
  private readonly settings = inject(SettingsService);

  /** bound from route param via withComponentInputBinding */
  readonly id = input<string>();
  protected readonly poId = computed(() => (this.id() ? Number(this.id()) : undefined));
  protected readonly isEdit = computed(() => this.poId() !== undefined);

  protected readonly gstRates = GST_RATES;
  protected readonly today = startOfToday();
  protected readonly suppliers = toSignal(inject(SupplierApi).activeOptions().pipe(catchError(() => of<Supplier[]>([]))), { initialValue: [] as Supplier[] });
  protected readonly warehouses = toSignal(inject(WarehouseApi).options().pipe(catchError(() => of<Warehouse[]>([]))), { initialValue: [] as Warehouse[] });

  protected readonly form = this.fb.group({
    supplierId: this.fb.control<number | null>(null, Validators.required),
    warehouseId: this.fb.control<number | null>(this.settings.defaultWarehouseId() ?? this.auth.user()?.defaultWarehouseId ?? null, Validators.required),
    expectedDate: this.fb.control<Date | null>(null, [Validators.required, AppValidators.futureOrToday]),
    notes: this.fb.control('', Validators.maxLength(500)),
    items: this.fb.array<FormGroup<PoLineForm>>([], AppValidators.orderLines(1)),
  });

  get items() {
    return this.form.controls.items;
  }

  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal<'draft' | 'submit' | null>(null);
  protected readonly submitted = signal(false);
  private readonly saved = signal(false);
  private original: PurchaseOrder | null = null;

  private readonly formValue = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue()), map(() => this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });

  private readonly supplier = computed(() => this.suppliers().find((s) => s.id === this.formValue().supplierId) ?? null);
  private readonly warehouse = computed(() => this.warehouses().find((w) => w.id === this.formValue().warehouseId) ?? null);
  protected readonly taxType = computed(() => taxTypeFor(this.supplier()?.address.stateCode, this.warehouse()?.stateCode));
  protected readonly totals = computed(() =>
    calculateTotals(
      this.formValue().items.map((l) => ({ qty: l.quantity ?? 0, rate: l.unitCost ?? 0, gst: l.gstRate ?? 0, discountPct: 0 })),
      this.taxType() === 'CGST_SGST',
    ),
  );

  constructor() {
    effect(() => {
      const id = this.poId();
      untracked(() => (id !== undefined ? this.load(id) : this.addLine()));
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.saved();
  }

  private newLine(l?: Partial<PoLine>): FormGroup<PoLineForm> {
    return this.fb.group({
      productId: this.fb.control<number | null>(l?.productId ?? null, Validators.required),
      productName: this.fb.control(l?.productName ?? ''),
      sku: this.fb.control(l?.sku ?? ''),
      quantity: this.fb.control<number | null>(l?.quantity ?? 1, [Validators.required, AppValidators.integer, Validators.min(1), Validators.max(100000)]),
      unitCost: this.fb.control<number | null>(l?.unitCost ?? null, [Validators.required, Validators.min(0.01), AppValidators.maxDecimals(2)]),
      gstRate: this.fb.control<number>(l?.gstRate ?? 18, Validators.required),
    });
  }

  addLine(): void {
    this.items.push(this.newLine());
  }

  removeLine(i: number): void {
    this.items.removeAt(i);
    this.items.markAsDirty();
  }

  onProductSelected(i: number, p: Product): void {
    const line = this.items.at(i);
    line.patchValue({ productName: p.name, sku: p.sku, unitCost: p.costPrice, gstRate: p.gstRate });
  }

  protected lineTotal(i: number): number {
    const l = this.formValue().items[i];
    if (!l) return 0;
    const taxable = lineTaxable({ qty: l.quantity ?? 0, rate: l.unitCost ?? 0, gst: l.gstRate ?? 0, discountPct: 0 });
    return round2(taxable * (1 + (l.gstRate ?? 0) / 100));
  }

  protected productError(i: number): string | null {
    const c = this.items.at(i).controls.productId;
    if (!(c.touched || this.submitted()) || c.valid) return null;
    return 'Select a product';
  }

  private load(id: number): void {
    this.loading.set(true);
    this.api
      .getById(id)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (po) => {
          if (po.status !== 'DRAFT') {
            this.notify.error(`Only DRAFT purchase orders can be edited (${po.poNumber} is ${po.status}).`);
            void this.router.navigate(['/purchase-orders', po.id]);
            return;
          }
          this.original = po;
          this.items.clear();
          po.items.forEach((l) => this.items.push(this.newLine(l)));
          this.form.patchValue({ supplierId: po.supplierId, warehouseId: po.warehouseId, expectedDate: fromIsoDate(po.expectedDate), notes: po.notes ?? '' });
          this.form.markAsPristine();
        },
        error: () => this.loadError.set('Purchase order could not be loaded.'),
      });
  }

  save(submit: boolean): void {
    if (this.saving()) return;
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.notify.error('Please fix the highlighted fields.');
      return;
    }
    const v = this.form.getRawValue();
    const totals = this.totals();
    const now = new Date().toISOString();
    const items: PoLine[] = v.items.map((l, i) => ({
      lineNo: i + 1,
      productId: Number(l.productId),
      productName: l.productName,
      sku: l.sku,
      quantity: Number(l.quantity),
      receivedQty: 0,
      unitCost: Number(l.unitCost),
      gstRate: Number(l.gstRate),
    }));
    const build = (poNumber: string): PoInput => ({
      ...(this.original ? stripRelations(this.original) : {}),
      poNumber,
      supplierId: Number(v.supplierId),
      warehouseId: Number(v.warehouseId),
      status: submit ? 'SUBMITTED' : 'DRAFT',
      orderDate: this.original?.orderDate ?? toIsoDate(new Date())!,
      expectedDate: toIsoDate(v.expectedDate)!,
      notes: v.notes.trim(),
      items,
      subtotal: totals.subtotal,
      taxType: this.taxType(),
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
      submittedAt: submit ? now : null,
      approvedBy: null,
      approvedAt: null,
      rejectionReason: null,
    });

    const id = this.poId();
    const req$: Observable<PurchaseOrder> =
      id !== undefined && this.original
        ? this.api.update(id, build(this.original.poNumber))
        : this.api.nextNumber().pipe(switchMap((no) => this.api.create(build(no))));

    this.saving.set(submit ? 'submit' : 'draft');
    req$.pipe(finalize(() => this.saving.set(null))).subscribe({
      next: (po) => {
        this.saved.set(true);
        this.notify.success(`${po.poNumber} ${submit ? 'submitted for approval' : 'saved as draft'}`);
        void this.router.navigate(['/purchase-orders', po.id]);
      },
      error: (err: unknown) => applyServerErrors(this.form, err),
    });
  }
}

function stripRelations(po: PurchaseOrder): Omit<PurchaseOrder, 'id' | 'supplier' | 'warehouse'> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, supplier, warehouse, ...rest } = po;
  return rest;
}
