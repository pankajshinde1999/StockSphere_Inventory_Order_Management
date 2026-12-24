import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Observable, catchError, debounceTime, distinctUntilChanged, filter, finalize, map, of, startWith, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { HasUnsavedChanges } from '../../../../core/guards/unsaved-changes.guard';
import { DISCOUNT_LIMITS } from '../../../../core/models';
import { NotificationService } from '../../../../core/services/notification.service';
import { SettingsService } from '../../../../core/services/settings.service';
import { FieldError } from '../../../../shared/components/field-error/field-error';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { ReasonDialog, ReasonDialogData } from '../../../../shared/components/reason-dialog/reason-dialog';
import { InrPipe } from '../../../../shared/pipes/inr.pipe';
import { fromIsoDate, startOfToday, toIsoDate } from '../../../../shared/utils/date.util';
import { applyServerErrors } from '../../../../shared/utils/form-errors.util';
import { calculateTotals, lineTaxable, round2, taxTypeFor } from '../../../../shared/utils/gst.util';
import { AppValidators } from '../../../../shared/validators/app-validators';
import { StockApi, WarehouseApi } from '../../../inventory/data/inventory.api';
import { Warehouse, availableOf } from '../../../inventory/data/inventory.models';
import { CustomerApi } from '../../../parties/data/party.api';
import { Customer } from '../../../parties/data/party.models';
import { ProductAutocomplete } from '../../../products/components/product-autocomplete/product-autocomplete';
import { GST_RATES, Product } from '../../../products/data/product.models';
import { SoWorkflowService } from '../../data/so-workflow.service';
import { SalesOrderApi } from '../../data/so.api';
import { SalesOrder, SoInput, SoLine, exceedsCredit } from '../../data/so.models';

interface SoLineForm {
  productId: FormControl<number | null>;
  productName: FormControl<string>;
  sku: FormControl<string>;
  quantity: FormControl<number | null>;
  unitPrice: FormControl<number | null>;
  discountPct: FormControl<number | null>;
  gstRate: FormControl<number>;
}

/** BR-08: discount limit depends on the user's role. */
function discountLimit(max: number) {
  return (c: AbstractControl): ValidationErrors | null => (Number(c.value) > max ? { discountLimit: { max } } : null);
}

@Component({
  selector: 'app-so-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatAutocompleteModule,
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
  templateUrl: './so-form.html',
  styleUrl: './so-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SoForm implements HasUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(SalesOrderApi);
  private readonly workflow = inject(SoWorkflowService);
  private readonly customerApi = inject(CustomerApi);
  private readonly stockApi = inject(StockApi);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly auth = inject(AuthService);
  private readonly settings = inject(SettingsService);

  readonly id = input<string>();
  protected readonly soId = computed(() => (this.id() ? Number(this.id()) : undefined));
  protected readonly isEdit = computed(() => this.soId() !== undefined);

  protected readonly gstRates = GST_RATES;
  protected readonly today = startOfToday();
  protected readonly maxDiscount = DISCOUNT_LIMITS[this.auth.role() ?? 'VIEWER'];
  protected readonly isAdmin = computed(() => this.auth.role() === 'ADMIN');
  protected readonly warehouses = toSignal(inject(WarehouseApi).options().pipe(catchError(() => of<Warehouse[]>([]))), { initialValue: [] as Warehouse[] });

  // ---- customer autocomplete
  protected readonly customerText = new FormControl<string | Customer>('', { nonNullable: true });
  protected readonly customerOptions = signal<Customer[]>([]);
  protected readonly customer = signal<Customer | null>(null);
  protected readonly displayCustomer = (c: Customer | string | null): string => (c && typeof c === 'object' ? c.name : (c ?? ''));

  protected readonly form = this.fb.group({
    customerId: this.fb.control<number | null>(null, Validators.required),
    warehouseId: this.fb.control<number | null>(this.settings.defaultWarehouseId() ?? this.auth.user()?.defaultWarehouseId ?? null, Validators.required),
    deliveryDate: this.fb.control<Date | null>(null, [Validators.required, AppValidators.futureOrToday]),
    notes: this.fb.control('', Validators.maxLength(500)),
    items: this.fb.array<FormGroup<SoLineForm>>([], AppValidators.orderLines(1)),
  });

  get items() {
    return this.form.controls.items;
  }

  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal<'draft' | 'confirm' | null>(null);
  protected readonly submitted = signal(false);
  private readonly saved = signal(false);
  private original: SalesOrder | null = null;

  private readonly formValue = toSignal(this.form.valueChanges.pipe(startWith(null), map(() => this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });

  private readonly warehouse = computed(() => this.warehouses().find((w) => w.id === this.formValue().warehouseId) ?? null);
  protected readonly taxType = computed(() => taxTypeFor(this.customer()?.address.stateCode, this.warehouse()?.stateCode));
  protected readonly totals = computed(() =>
    calculateTotals(
      this.formValue().items.map((l) => ({ qty: l.quantity ?? 0, rate: l.unitPrice ?? 0, gst: l.gstRate ?? 0, discountPct: l.discountPct ?? 0 })),
      this.taxType() === 'CGST_SGST',
    ),
  );

  // ---- stock availability in the chosen warehouse
  protected readonly availability = signal<Map<number, number>>(new Map());
  private readonly availabilityKey = computed(() => {
    const v = this.formValue();
    const ids = [...new Set(v.items.map((l) => l.productId).filter((id): id is number => id !== null))].sort((a, b) => a - b);
    return JSON.stringify({ wh: v.warehouseId, ids });
  });
  protected readonly stockIssues = computed(() => {
    const avail = this.availability();
    return this.formValue()
      .items.map((l, i) => ({ i, l }))
      .filter(({ l }) => l.productId !== null && (l.quantity ?? 0) > (avail.get(l.productId) ?? 0))
      .map(({ i }) => i);
  });

  protected readonly creditExceeded = computed(() => exceedsCredit(this.customer(), this.totals().grandTotal));
  protected readonly creditRemaining = computed(() => {
    const c = this.customer();
    return c ? round2(c.creditLimit - c.outstanding - this.totals().grandTotal) : null;
  });

  constructor() {
    effect(() => {
      const id = this.soId();
      untracked(() => (id !== undefined ? this.load(id) : this.addLine()));
    });

    this.customerText.valueChanges
      .pipe(
        filter((v): v is string => typeof v === 'string'),
        map((v) => v.trim()),
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((term) => this.customerApi.search(term).pipe(catchError(() => of<Customer[]>([])))),
        takeUntilDestroyed(),
      )
      .subscribe((list) => this.customerOptions.set(list));

    this.customerText.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => {
      if (typeof v === 'string' && this.customer()) {
        this.customer.set(null);
        this.form.controls.customerId.setValue(null);
      }
    });

    toObservable(this.availabilityKey)
      .pipe(
        debounceTime(150),
        distinctUntilChanged(),
        map((k) => JSON.parse(k) as { wh: number | null; ids: number[] }),
        switchMap(({ wh, ids }) =>
          wh && ids.length
            ? this.stockApi.forProducts(ids, wh).pipe(
                map((rows) => new Map(ids.map((id) => [id, availableOf(rows.find((r) => r.productId === id))]))),
                catchError(() => of(new Map<number, number>())),
              )
            : of(new Map<number, number>()),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((m) => this.availability.set(m));
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.saved();
  }

  protected loadCustomers(): void {
    if (!this.customerOptions().length) this.customerApi.search('').subscribe((l) => this.customerOptions.set(l));
  }

  protected selectCustomer(e: MatAutocompleteSelectedEvent): void {
    const c = e.option.value as Customer;
    this.customer.set(c);
    this.form.controls.customerId.setValue(c.id);
    this.form.controls.customerId.markAsDirty();
  }

  private newLine(l?: Partial<SoLine>): FormGroup<SoLineForm> {
    return this.fb.group({
      productId: this.fb.control<number | null>(l?.productId ?? null, Validators.required),
      productName: this.fb.control(l?.productName ?? ''),
      sku: this.fb.control(l?.sku ?? ''),
      quantity: this.fb.control<number | null>(l?.quantity ?? 1, [Validators.required, AppValidators.integer, Validators.min(1), Validators.max(100000)]),
      unitPrice: this.fb.control<number | null>(l?.unitPrice ?? null, [Validators.required, Validators.min(0.01), AppValidators.maxDecimals(2)]),
      discountPct: this.fb.control<number | null>(l?.discountPct ?? 0, [Validators.min(0), AppValidators.maxDecimals(2), discountLimit(this.maxDiscount)]),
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
    this.items.at(i).patchValue({ productName: p.name, sku: p.sku, unitPrice: p.sellingPrice, gstRate: p.gstRate });
  }

  protected available(i: number): number | null {
    const id = this.formValue().items[i]?.productId;
    return id ? (this.availability().get(id) ?? null) : null;
  }

  protected lineTotal(i: number): number {
    const l = this.formValue().items[i];
    if (!l) return 0;
    const taxable = lineTaxable({ qty: l.quantity ?? 0, rate: l.unitPrice ?? 0, gst: l.gstRate ?? 0, discountPct: l.discountPct ?? 0 });
    return round2(taxable * (1 + (l.gstRate ?? 0) / 100));
  }

  protected productError(i: number): string | null {
    const c = this.items.at(i).controls.productId;
    return (c.touched || this.submitted()) && c.invalid ? 'Select a product' : null;
  }

  private load(id: number): void {
    this.loading.set(true);
    this.api
      .getById(id, ['customer'])
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (so) => {
          if (so.status !== 'DRAFT') {
            this.notify.error(`Only DRAFT sales orders can be edited (${so.soNumber} is ${so.status}).`);
            void this.router.navigate(['/sales-orders', so.id]);
            return;
          }
          this.original = so;
          this.items.clear();
          so.items.forEach((l) => this.items.push(this.newLine(l)));
          if (so.customer) {
            this.customer.set(so.customer);
            this.customerText.setValue(so.customer, { emitEvent: false });
          }
          this.form.patchValue({ customerId: so.customerId, warehouseId: so.warehouseId, deliveryDate: fromIsoDate(so.deliveryDate), notes: so.notes ?? '' });
          this.form.markAsPristine();
        },
        error: () => this.loadError.set('Sales order could not be loaded.'),
      });
  }

  save(confirm: boolean): void {
    if (this.saving()) return;
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.customerText.markAsTouched();
      this.notify.error('Please fix the highlighted fields.');
      return;
    }
    if (confirm && this.stockIssues().length) {
      this.notify.error('Some lines exceed the available stock in this warehouse. Reduce the quantity or save as draft.');
      return;
    }
    if (confirm && this.creditExceeded()) {
      if (!this.isAdmin()) {
        this.notify.error('Credit limit exceeded. Save as draft and ask an ADMIN to confirm with an override.');
        return;
      }
      const data: ReasonDialogData = {
        title: 'Override credit limit?',
        message: `This order takes ${this.customer()?.name} over the credit limit by ${Math.abs(this.creditRemaining() ?? 0).toLocaleString('en-IN', { style: 'currency', currency: 'INR' })}. The override is logged in the audit trail.`,
        label: 'Override reason',
        confirmText: 'Override & confirm',
        minLength: 10,
      };
      this.dialog
        .open(ReasonDialog, { data, width: '480px' })
        .afterClosed()
        .pipe(filter((r): r is string => !!r))
        .subscribe((reason) => this.persist(true, { reason }));
      return;
    }
    this.persist(confirm);
  }

  private persist(confirm: boolean, override?: { reason: string }): void {
    const v = this.form.getRawValue();
    const totals = this.totals();
    const items: SoLine[] = v.items.map((l, i) => ({
      lineNo: i + 1,
      productId: Number(l.productId),
      productName: l.productName,
      sku: l.sku,
      quantity: Number(l.quantity),
      unitPrice: Number(l.unitPrice),
      discountPct: Number(l.discountPct ?? 0),
      gstRate: Number(l.gstRate),
    }));
    const build = (soNumber: string): SoInput => ({
      ...(this.original ? stripRelations(this.original) : {}),
      soNumber,
      customerId: Number(v.customerId),
      warehouseId: Number(v.warehouseId),
      status: 'DRAFT',
      orderDate: this.original?.orderDate ?? toIsoDate(new Date())!,
      deliveryDate: toIsoDate(v.deliveryDate)!,
      notes: v.notes.trim(),
      items,
      subtotal: totals.subtotal,
      taxType: this.taxType(),
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
      creditOverride: false,
      creditOverrideReason: null,
      cancelReason: null,
    });
    const id = this.soId();
    const save$: Observable<SalesOrder> =
      id !== undefined && this.original
        ? this.api.update(id, build(this.original.soNumber))
        : this.api.nextNumber().pipe(switchMap((no) => this.api.create(build(no))));

    this.saving.set(confirm ? 'confirm' : 'draft');
    save$.pipe(finalize(() => this.saving.set(null))).subscribe({
      next: (so) => {
        this.saved.set(true);
        if (!confirm) {
          this.notify.success(`${so.soNumber} saved as draft`);
          void this.router.navigate(['/sales-orders', so.id]);
          return;
        }
        this.saving.set('confirm');
        this.workflow
          .confirm(so, override)
          .pipe(
            finalize(() => {
              this.saving.set(null);
              void this.router.navigate(['/sales-orders', so.id]);
            }),
          )
          .subscribe({
            next: () => this.notify.success(`${so.soNumber} confirmed — stock reserved`),
            error: () => this.notify.error(`${so.soNumber} was saved as DRAFT but could not be confirmed.`),
          });
      },
      error: (err: unknown) => applyServerErrors(this.form, err),
    });
  }
}

function stripRelations(so: SalesOrder): Omit<SalesOrder, 'id' | 'customer' | 'warehouse'> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, customer, warehouse, ...rest } = so;
  return rest;
}
