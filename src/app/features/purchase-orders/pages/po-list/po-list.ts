import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, TemplateRef, computed, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { catchError, debounceTime, of } from 'rxjs';
import { PERMISSIONS } from '../../../../core/models';
import { syncListQueryWithUrl } from '../../../../core/state/url-sync';
import { CellContext, ColumnDef } from '../../../../shared/components/data-table/column-def';
import { DataTable } from '../../../../shared/components/data-table/data-table';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { SearchBox } from '../../../../shared/components/search-box/search-box';
import { StatusChip } from '../../../../shared/components/status-chip/status-chip';
import { HasRoleDirective } from '../../../../shared/directives/has-role.directive';
import { EnumLabelPipe } from '../../../../shared/pipes/enum-label.pipe';
import { InrPipe } from '../../../../shared/pipes/inr.pipe';
import { downloadCsv } from '../../../../shared/utils/csv-export.util';
import { fromIsoDate, toIsoDate } from '../../../../shared/utils/date.util';
import { SupplierApi } from '../../../parties/data/party.api';
import { Supplier } from '../../../parties/data/party.models';
import { PO_STATUSES, PurchaseOrder } from '../../data/po.models';
import { PoListStore } from '../../state/po-list.store';

@Component({
  selector: 'app-po-list',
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
    SearchBox,
    StatusChip,
    HasRoleDirective,
    EnumLabelPipe,
    InrPipe,
  ],
  templateUrl: './po-list.html',
  styleUrl: './po-list.scss',
  providers: [PoListStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PoList {
  protected readonly store = inject(PoListStore);
  private readonly router = inject(Router);
  protected readonly perms = PERMISSIONS;
  protected readonly statuses = PO_STATUSES;
  protected readonly suppliers = toSignal(inject(SupplierApi).getAll({ _sort: 'name', _order: 'asc' }).pipe(catchError(() => of<Supplier[]>([]))), {
    initialValue: [] as Supplier[],
  });

  protected readonly filters = inject(NonNullableFormBuilder).group({
    status: [''],
    supplierId: [null as number | null],
    from: [null as Date | null],
    to: [null as Date | null],
  });

  private readonly dateTpl = viewChild.required<TemplateRef<CellContext<PurchaseOrder>>>('dateTpl');
  private readonly statusTpl = viewChild.required<TemplateRef<CellContext<PurchaseOrder>>>('statusTpl');
  private readonly totalTpl = viewChild.required<TemplateRef<CellContext<PurchaseOrder>>>('totalTpl');

  protected readonly columns = computed<ColumnDef<PurchaseOrder>[]>(() => [
    { key: 'poNumber', header: 'PO #', sortable: true },
    { key: 'supplier', header: 'Supplier', cell: (p) => p.supplier?.name ?? `#${p.supplierId}` },
    { key: 'warehouse', header: 'Warehouse', cell: (p) => p.warehouse?.code ?? '—', hideOnMobile: true },
    { key: 'orderDate', header: 'Order date', sortable: true, template: this.dateTpl() },
    { key: 'expectedDate', header: 'Expected', sortable: true, cell: (p) => p.expectedDate, hideOnMobile: true },
    { key: 'status', header: 'Status', sortable: true, template: this.statusTpl() },
    { key: 'grandTotal', header: 'Total', sortable: true, align: 'end', template: this.totalTpl() },
  ]);

  constructor() {
    syncListQueryWithUrl(this.store.query, [
      { key: 'status' },
      { key: 'supplierId', type: 'number' },
      { key: 'orderDate_gte' },
      { key: 'orderDate_lte' },
    ]);
    const f = this.store.query().filters ?? {};
    this.filters.setValue(
      {
        status: typeof f['status'] === 'string' ? f['status'] : '',
        supplierId: typeof f['supplierId'] === 'number' ? f['supplierId'] : null,
        from: typeof f['orderDate_gte'] === 'string' ? fromIsoDate(f['orderDate_gte']) : null,
        to: typeof f['orderDate_lte'] === 'string' ? fromIsoDate(f['orderDate_lte']) : null,
      },
      { emitEvent: false },
    );
    this.filters.valueChanges.pipe(debounceTime(200), takeUntilDestroyed()).subscribe(() => {
      const v = this.filters.getRawValue();
      this.store.setFilters({ status: v.status, supplierId: v.supplierId, orderDate_gte: toIsoDate(v.from), orderDate_lte: toIsoDate(v.to) });
    });
  }

  onPage(e: PageEvent): void {
    this.store.setPage(e.pageIndex + 1, e.pageSize);
  }

  onSort(s: Sort): void {
    this.store.setSort(s.active, s.direction);
  }

  open(p: PurchaseOrder): void {
    void this.router.navigate(['/purchase-orders', p.id]);
  }

  clear(): void {
    this.filters.reset({ status: '', supplierId: null, from: null, to: null });
  }

  exportCsv(): void {
    downloadCsv(`purchase-orders-page-${this.store.query().page}`, this.store.items(), [
      { header: 'PO #', value: (p) => p.poNumber },
      { header: 'Supplier', value: (p) => p.supplier?.name },
      { header: 'Warehouse', value: (p) => p.warehouse?.code },
      { header: 'Order date', value: (p) => p.orderDate },
      { header: 'Expected date', value: (p) => p.expectedDate },
      { header: 'Status', value: (p) => p.status },
      { header: 'Subtotal', value: (p) => p.subtotal },
      { header: 'Tax', value: (p) => p.taxAmount },
      { header: 'Grand total', value: (p) => p.grandTotal },
    ]);
  }
}
