import { ChangeDetectionStrategy, Component, effect, inject, input, output, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { debounceTime, map } from 'rxjs';
import { FilterValue } from '../../../../core/models';
import { EnumLabelPipe } from '../../../../shared/pipes/enum-label.pipe';
import { Category } from '../../../categories/data/category.models';
import { PRODUCT_STATUSES } from '../../data/product.models';

export interface ProductFilterValue {
  categoryId: number[];
  status: string;
  sellingPrice_gte: number | null;
  sellingPrice_lte: number | null;
  lowStock: boolean;
}

/** Presentational: receives current filters + categories, emits a new filter object. */
@Component({
  selector: 'app-product-filters',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatSelectModule, MatInputModule, MatSlideToggleModule, MatButtonModule, MatIconModule, EnumLabelPipe],
  templateUrl: './product-filters.html',
  styleUrl: './product-filters.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductFilters {
  readonly value = input<Record<string, FilterValue>>({});
  readonly categories = input<Category[]>([]);
  readonly filtersChange = output<Record<string, FilterValue>>();

  protected readonly statuses = PRODUCT_STATUSES;
  protected readonly form = inject(NonNullableFormBuilder).group({
    categoryId: [[] as number[]],
    status: [''],
    sellingPrice_gte: [null as number | null],
    sellingPrice_lte: [null as number | null],
    lowStock: [false],
  });

  constructor() {
    effect(() => {
      const v = this.value();
      untracked(() =>
        this.form.setValue(
          {
            categoryId: Array.isArray(v['categoryId']) ? v['categoryId'].map(Number) : v['categoryId'] != null && v['categoryId'] !== '' ? [Number(v['categoryId'])] : [],
            status: typeof v['status'] === 'string' ? v['status'] : '',
            sellingPrice_gte: typeof v['sellingPrice_gte'] === 'number' ? v['sellingPrice_gte'] : null,
            sellingPrice_lte: typeof v['sellingPrice_lte'] === 'number' ? v['sellingPrice_lte'] : null,
            lowStock: v['lowStock'] === true,
          },
          { emitEvent: false },
        ),
      );
    });

    this.form.valueChanges
      .pipe(
        debounceTime(300),
        map(() => this.form.getRawValue()),
        takeUntilDestroyed(),
      )
      .subscribe((v) => {
        if (this.form.invalid) return;
        this.filtersChange.emit({
          categoryId: v.categoryId,
          status: v.status,
          sellingPrice_gte: v.sellingPrice_gte ?? null,
          sellingPrice_lte: v.sellingPrice_lte ?? null,
          lowStock: v.lowStock || null,
        });
      });
  }

  protected get hasFilters(): boolean {
    const v = this.form.getRawValue();
    return v.categoryId.length > 0 || !!v.status || v.sellingPrice_gte != null || v.sellingPrice_lte != null || v.lowStock;
  }

  reset(): void {
    this.form.reset({ categoryId: [], status: '', sellingPrice_gte: null, sellingPrice_lte: null, lowStock: false });
  }
}
