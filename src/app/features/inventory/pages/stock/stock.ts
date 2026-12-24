import { ChangeDetectionStrategy, Component, TemplateRef, computed, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { catchError, filter, of } from 'rxjs';
import { PERMISSIONS } from '../../../../core/models';
import { syncListQueryWithUrl } from '../../../../core/state/url-sync';
import { CellContext, ColumnDef } from '../../../../shared/components/data-table/column-def';
import { DataTable } from '../../../../shared/components/data-table/data-table';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { SearchBox } from '../../../../shared/components/search-box/search-box';
import { StatusChip } from '../../../../shared/components/status-chip/status-chip';
import { HasRoleDirective } from '../../../../shared/directives/has-role.directive';
import { downloadCsv } from '../../../../shared/utils/csv-export.util';
import { CategoryApi } from '../../../categories/data/category.api';
import { Category } from '../../../categories/data/category.models';
import { StockAdjustDialog, StockAdjustDialogData } from '../../components/stock-adjust-dialog/stock-adjust-dialog';
import { StockTransferDialog, StockTransferDialogData } from '../../components/stock-transfer-dialog/stock-transfer-dialog';
import { WarehouseApi } from '../../data/inventory.api';
import { Warehouse, availableOf } from '../../data/inventory.models';
import { StockGridRow, StockGridStore } from '../../state/stock-grid.store';

/** Product × warehouse grid with on-hand / reserved / available per cell. */
@Component({
  selector: 'app-stock-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTooltipModule,
    DataTable,
    PageHeader,
    SearchBox,
    StatusChip,
    HasRoleDirective,
  ],
  templateUrl: './stock.html',
  styleUrl: './stock.scss',
  providers: [StockGridStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StockPage {
  protected readonly store = inject(StockGridStore);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  protected readonly perms = PERMISSIONS;
  protected readonly available = availableOf;

  protected readonly warehouses = toSignal(inject(WarehouseApi).options().pipe(catchError(() => of<Warehouse[]>([]))), {
    initialValue: [] as Warehouse[],
  });
  protected readonly categories = toSignal(inject(CategoryApi).options().pipe(catchError(() => of<Category[]>([]))), {
    initialValue: [] as Category[],
  });

  protected readonly filters = inject(NonNullableFormBuilder).group({
    categoryId: [null as number | null],
    lowStock: [false],
  });

  private readonly whTpl = viewChild.required<TemplateRef<CellContext<StockGridRow>>>('whTpl');
  private readonly totalTpl = viewChild.required<TemplateRef<CellContext<StockGridRow>>>('totalTpl');
  private readonly statusTpl = viewChild.required<TemplateRef<CellContext<StockGridRow>>>('statusTpl');
  private readonly actionsTpl = viewChild.required<TemplateRef<CellContext<StockGridRow>>>('actionsTpl');

  protected readonly columns = computed<ColumnDef<StockGridRow>[]>(() => [
    { key: 'sku', header: 'SKU', sortable: true, cell: (r) => r.product.sku },
    { key: 'name', header: 'Product', sortable: true, cell: (r) => r.product.name },
    ...this.warehouses().map<ColumnDef<StockGridRow>>((w) => ({
      key: `wh-${w.id}`,
      header: w.code,
      align: 'end',
      template: this.whTpl(),
      data: w.id,
    })),
    { key: 'available', header: 'Total available', align: 'end', template: this.totalTpl() },
    { key: 'reorderLevel', header: 'Reorder lvl', sortable: true, align: 'end', cell: (r) => r.product.reorderLevel, hideOnMobile: true },
    { key: 'status', header: 'Level', template: this.statusTpl() },
    { key: 'actions', header: '', align: 'end', template: this.actionsTpl(), hideLabelOnMobile: true },
  ]);

  constructor() {
    syncListQueryWithUrl(this.store.query, [
      { key: 'categoryId', type: 'number' },
      { key: 'lowStock', type: 'boolean' },
    ]);
    const f = this.store.query().filters ?? {};
    this.filters.setValue({ categoryId: typeof f['categoryId'] === 'number' ? f['categoryId'] : null, lowStock: f['lowStock'] === true }, { emitEvent: false });
    this.filters.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.store.patchFilters({ categoryId: v.categoryId ?? null, lowStock: v.lowStock || null }));
  }

  protected cell(row: StockGridRow, column: ColumnDef<StockGridRow>) {
    return row.byWarehouse[column.data as number];
  }

  onPage(e: PageEvent): void {
    this.store.setPage(e.pageIndex + 1, e.pageSize);
  }

  onSort(s: Sort): void {
    this.store.setSort(s.active === 'available' ? 'name' : s.active, s.direction);
  }

  open(row: StockGridRow): void {
    void this.router.navigate(['/products', row.id]);
  }

  adjust(row: StockGridRow, event: Event): void {
    event.stopPropagation();
    const data: StockAdjustDialogData = { product: row.product, stock: row.stock, warehouses: this.warehouses() };
    this.dialog
      .open(StockAdjustDialog, { data, width: '520px' })
      .afterClosed()
      .pipe(filter((ok) => ok === true))
      .subscribe(() => this.store.refresh());
  }

  transfer(row: StockGridRow, event: Event): void {
    event.stopPropagation();
    const data: StockTransferDialogData = { product: row.product, stock: row.stock, warehouses: this.warehouses() };
    this.dialog
      .open(StockTransferDialog, { data, width: '520px' })
      .afterClosed()
      .pipe(filter((ok) => ok === true))
      .subscribe(() => this.store.refresh());
  }

  exportCsv(): void {
    const whs = this.warehouses();
    downloadCsv(`stock-page-${this.store.query().page}`, this.store.items(), [
      { header: 'SKU', value: (r) => r.product.sku },
      { header: 'Product', value: (r) => r.product.name },
      ...whs.flatMap((w) => [
        { header: `${w.code} on hand`, value: (r: StockGridRow) => r.byWarehouse[w.id]?.onHand ?? 0 },
        { header: `${w.code} reserved`, value: (r: StockGridRow) => r.byWarehouse[w.id]?.reserved ?? 0 },
      ]),
      { header: 'Total available', value: (r) => r.available },
      { header: 'Reorder level', value: (r) => r.product.reorderLevel },
      { header: 'Low stock', value: (r) => (r.low ? 'YES' : 'NO') },
    ]);
  }
}
