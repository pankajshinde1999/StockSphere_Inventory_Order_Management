import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NgOptimizedImage } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { catchError, finalize, map, of, startWith } from 'rxjs';
import { HasUnsavedChanges } from '../../../../core/guards/unsaved-changes.guard';
import { NotificationService } from '../../../../core/services/notification.service';
import { FieldError } from '../../../../shared/components/field-error/field-error';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { EnumLabelPipe } from '../../../../shared/pipes/enum-label.pipe';
import { applyServerErrors } from '../../../../shared/utils/form-errors.util';
import { GroupErrorMatcher } from '../../../../shared/utils/group-error-matcher';
import { AppValidators } from '../../../../shared/validators/app-validators';
import { uniqueSkuValidator } from '../../../../shared/validators/unique-sku.validator';
import { CategoryApi } from '../../../categories/data/category.api';
import { Category } from '../../../categories/data/category.models';
import { ProductApi } from '../../data/product.api';
import { GST_RATES, PRODUCT_STATUSES, Product, ProductInput, ProductStatus, UNITS, Unit } from '../../data/product.models';

/** FR-25: create and edit share one component; mode is decided by the `id` route input. */
@Component({
  selector: 'app-product-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    NgOptimizedImage,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    FieldError,
    PageHeader,
    EnumLabelPipe,
  ],
  templateUrl: './product-form.html',
  styleUrl: './product-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductForm implements HasUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ProductApi);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);

  readonly id = input<string>();
  protected readonly productId = computed(() => (this.id() ? Number(this.id()) : undefined));
  protected readonly isEdit = computed(() => this.productId() !== undefined);

  protected readonly units = UNITS;
  protected readonly gstRates = GST_RATES;
  protected readonly statuses = PRODUCT_STATUSES;
  protected readonly priceMatcher = new GroupErrorMatcher(['sellBelowCost', 'sellAboveMrp']);
  protected readonly categories = toSignal(inject(CategoryApi).options().pipe(catchError(() => of<Category[]>([]))), {
    initialValue: [] as Category[],
  });

  protected readonly form = this.fb.group(
    {
      sku: this.fb.control('', {
        validators: [Validators.required, AppValidators.sku],
        asyncValidators: [uniqueSkuValidator(this.api, () => this.productId())],
      }),
      name: this.fb.control('', [Validators.required, AppValidators.notBlank, Validators.minLength(3), Validators.maxLength(120)]),
      categoryId: this.fb.control<number | null>(null, Validators.required),
      unit: this.fb.control<Unit>('PCS', Validators.required),
      hsnCode: this.fb.control('', [Validators.required, AppValidators.hsn]),
      gstRate: this.fb.control<number>(18, [Validators.required, AppValidators.oneOf(GST_RATES)]),
      costPrice: this.fb.control<number | null>(null, [Validators.required, AppValidators.positive, AppValidators.maxDecimals(2)]),
      sellingPrice: this.fb.control<number | null>(null, [Validators.required, AppValidators.positive, AppValidators.maxDecimals(2)]),
      mrp: this.fb.control<number | null>(null, [Validators.required, AppValidators.positive, AppValidators.maxDecimals(2)]),
      reorderLevel: this.fb.control<number | null>(0, [Validators.required, Validators.min(0), AppValidators.integer]),
      status: this.fb.control<ProductStatus>('ACTIVE'),
      description: this.fb.control('', Validators.maxLength(1000)),
      imageUrl: this.fb.control('', AppValidators.httpsUrl),
    },
    { validators: AppValidators.priceOrder() },
  );

  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  private readonly saved = signal(false);
  private original: Product | null = null;

  protected readonly status = toSignal(this.form.statusChanges.pipe(startWith(this.form.status)), { initialValue: this.form.status });
  protected readonly imageUrl = toSignal(
    this.form.controls.imageUrl.valueChanges.pipe(
      startWith(''),
      map((u) => (AppValidators.httpsUrl(this.form.controls.imageUrl) === null && u ? u : null)),
    ),
    { initialValue: null },
  );
  protected readonly margin = toSignal(
    this.form.valueChanges.pipe(
      map(() => {
        const { costPrice, sellingPrice } = this.form.getRawValue();
        return costPrice && sellingPrice ? Math.round(((sellingPrice - costPrice) / sellingPrice) * 1000) / 10 : null;
      }),
    ),
    { initialValue: null },
  );

  constructor() {
    effect(() => {
      const id = this.productId();
      if (id !== undefined) untracked(() => this.load(id));
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.saved();
  }

  private load(id: number): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api
      .getById(id)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (p) => {
          this.original = p;
          this.form.reset({
            sku: p.sku,
            name: p.name,
            categoryId: p.categoryId,
            unit: p.unit,
            hsnCode: p.hsnCode,
            gstRate: p.gstRate,
            costPrice: p.costPrice,
            sellingPrice: p.sellingPrice,
            mrp: p.mrp,
            reorderLevel: p.reorderLevel,
            status: p.status,
            description: p.description ?? '',
            imageUrl: p.imageUrl ?? '',
          });
        },
        error: () => this.loadError.set('Product could not be loaded.'),
      });
  }

  protected uppercaseSku(): void {
    const c = this.form.controls.sku;
    if (c.value !== c.value.toUpperCase().trim()) c.setValue(c.value.toUpperCase().trim());
  }

  save(): void {
    if (this.saving()) return; // FR-22: double submit is impossible
    this.uppercaseSku();
    if (this.form.invalid || this.form.pending) {
      this.form.markAllAsTouched();
      if (this.form.pending) this.notify.info('Still checking the SKU — try again in a moment.');
      return;
    }
    const v = this.form.getRawValue();
    const body: ProductInput = {
      ...(this.original ? stripRelations(this.original) : {}),
      sku: v.sku.trim().toUpperCase(),
      name: v.name.trim(),
      categoryId: Number(v.categoryId),
      unit: v.unit,
      hsnCode: v.hsnCode.trim(),
      gstRate: Number(v.gstRate),
      costPrice: Number(v.costPrice),
      sellingPrice: Number(v.sellingPrice),
      mrp: Number(v.mrp),
      reorderLevel: Number(v.reorderLevel),
      status: v.status,
      description: v.description.trim(),
      imageUrl: v.imageUrl.trim(),
    };
    const id = this.productId();
    const req$ = id !== undefined ? this.api.update(id, body) : this.api.create(body);

    this.saving.set(true);
    req$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (p) => {
        this.saved.set(true);
        this.notify.success(id !== undefined ? `Product ${p.sku} updated` : `Product ${p.sku} created`);
        void this.router.navigate(['/products', p.id]);
      },
      error: (err: unknown) => applyServerErrors(this.form, err),
    });
  }

  cancel(): void {
    const id = this.productId();
    void this.router.navigate(id !== undefined ? ['/products', id] : ['/products']);
  }
}

function stripRelations(p: Product): Omit<Product, 'id' | 'category'> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, category, ...rest } = p;
  return rest;
}
