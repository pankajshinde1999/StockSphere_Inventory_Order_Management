import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, TemplateRef, computed, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { catchError, debounceTime, of } from 'rxjs';
import { syncListQueryWithUrl } from '../../../../core/state/url-sync';
import { CellContext, ColumnDef } from '../../../../shared/components/data-table/column-def';
import { DataTable } from '../../../../shared/components/data-table/data-table';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { StatusChip } from '../../../../shared/components/status-chip/status-chip';
import { EnumLabelPipe, enumLabel } from '../../../../shared/pipes/enum-label.pipe';
import { downloadCsv } from '../../../../shared/utils/csv-export.util';
import { fromIsoDate, toIsoDate } from '../../../../shared/utils/date.util';
import { ProductAutocomplete } from '../../../products/components/product-autocomplete/product-autocomplete';
import { WarehouseApi } from '../../data/inventory.api';
import { MOVEMENT_TYPES, StockMovement, Warehouse, signedQuantity } from '../../data/inventory.models';
import { MovementListStore } from '../../state/movement-list.store';

/** Stock movement history with type / warehouse / product / date-range filters. */
@Component({
  selector: 'app-movements-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    DatePipe,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    DataTable,
    PageHeader,
    StatusChip,
    EnumLabelPipe,
    ProductAutocomplete,
  ],
  templateUrl: './movements.html',
  styleUrl: './movements.scss',
  providers: [MovementListStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MovementsPage {
  protected readonly store = inject(MovementListStore);
  protected readonly types = MOVEMENT_TYPES;
  protected readonly signed = signedQuantity;
  protected readonly warehouses = toSignal(inject(WarehouseApi).options().pipe(catchError(() => of<Warehouse[]>([]))), {
    initialValue: [] as Warehouse[],
  });

  protected readonly filters = inject(NonNullableFormBuilder).group({
    type: [''],
    warehouseId: [null as number | null],
    productId: [null as number | null],
    from: [null as Date | null],
    to: [null as Date | null],
  });

  private readonly dateTpl = viewChild.required<TemplateRef<CellContext<StockMovement>>>('dateTpl');
  private readonly typeTpl = viewChild.required<TemplateRef<CellContext<StockMovement>>>('typeTpl');
  private readonly qtyTpl = viewChild.required<TemplateRef<CellContext<StockMovement>>>('qtyTpl');
  private readonly productTpl = viewChild.required<TemplateRef<CellContext<StockMovement>>>('productTpl');

  protected readonly columns = computed<ColumnDef<StockMovement>[]>(() => [
    { key: 'createdAt', header: 'Date', sortable: true, template: this.dateTpl() },
    { key: 'product', header: 'Product', template: this.productTpl() },
    { key: 'warehouse', header: 'Warehouse', cell: (m) => m.warehouse?.code ?? '—' },
    { key: 'type', header: 'Type', sortable: true, template: this.typeTpl() },
    { key: 'quantity', header: 'Qty', align: 'end', template: this.qtyTpl() },
    { key: 'reference', header: 'Reference', cell: (m) => `${enumLabel(m.referenceType)}${m.referenceId ? ' #' + m.referenceId : ''}`, hideOnMobile: true },
    { key: 'reason', header: 'Reason', cell: (m) => [enumLabel(m.reason), m.remarks].filter(Boolean).join(' — ') || '—', hideOnMobile: true },
    { key: 'createdByName', header: 'By', hideOnMobile: true },
  ]);

  constructor() {
    syncListQueryWithUrl(this.store.query, [
      { key: 'type' },
      { key: 'warehouseId', type: 'number' },
      { key: 'productId', type: 'number' },
      { key: 'createdAt_gte' },
      { key: 'createdAt_lte' },
    ]);
    const f = this.store.query().filters ?? {};
    this.filters.setValue(
      {
        type: typeof f['type'] === 'string' ? f['type'] : '',
        warehouseId: typeof f['warehouseId'] === 'number' ? f['warehouseId'] : null,
        productId: typeof f['productId'] === 'number' ? f['productId'] : null,
        from: typeof f['createdAt_gte'] === 'string' ? fromIsoDate(f['createdAt_gte']) : null,
        to: typeof f['createdAt_lte'] === 'string' ? fromIsoDate(f['createdAt_lte']) : null,
      },
      { emitEvent: false },
    );
    this.filters.valueChanges.pipe(debounceTime(200), takeUntilDestroyed()).subscribe(() => {
      const v = this.filters.getRawValue();
      if (this.filters.invalid) return;
      const to = toIsoDate(v.to);
      this.store.setFilters({
        type: v.type,
        warehouseId: v.warehouseId,
        productId: v.productId,
        createdAt_gte: toIsoDate(v.from),
        // inclusive end date: compare against the end of that day
        createdAt_lte: to ? `${to}T23:59:59.999Z` : null,
      });
    });
  }

  onPage(e: PageEvent): void {
    this.store.setPage(e.pageIndex + 1, e.pageSize);
  }

  onSort(s: Sort): void {
    this.store.setSort(s.active, s.direction);
  }

  clear(): void {
    this.filters.reset({ type: '', warehouseId: null, productId: null, from: null, to: null });
  }

  exportCsv(): void {
    downloadCsv(`stock-movements-page-${this.store.query().page}`, this.store.items(), [
      { header: 'Date', value: (m) => m.createdAt },
      { header: 'SKU', value: (m) => m.product?.sku },
      { header: 'Product', value: (m) => m.product?.name },
      { header: 'Warehouse', value: (m) => m.warehouse?.code },
      { header: 'Type', value: (m) => m.type },
      { header: 'Quantity', value: (m) => signedQuantity(m) },
      { header: 'Reference', value: (m) => `${m.referenceType}${m.referenceId ? ' #' + m.referenceId : ''}` },
      { header: 'Reason', value: (m) => m.reason },
      { header: 'Remarks', value: (m) => m.remarks },
      { header: 'By', value: (m) => m.createdByName },
    ]);
  }
}
