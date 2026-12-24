import { ChangeDetectionStrategy, Component, TemplateRef, computed, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { catchError, filter, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { FilterValue, PERMISSIONS } from '../../../../core/models';
import { NotificationService } from '../../../../core/services/notification.service';
import { syncListQueryWithUrl } from '../../../../core/state/url-sync';
import { ConfirmDialog, ConfirmDialogData } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { CellContext, ColumnDef } from '../../../../shared/components/data-table/column-def';
import { DataTable } from '../../../../shared/components/data-table/data-table';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { SearchBox } from '../../../../shared/components/search-box/search-box';
import { StatusChip } from '../../../../shared/components/status-chip/status-chip';
import { HasRoleDirective } from '../../../../shared/directives/has-role.directive';
import { InrPipe } from '../../../../shared/pipes/inr.pipe';
import { downloadCsv } from '../../../../shared/utils/csv-export.util';
import { CategoryApi } from '../../../categories/data/category.api';
import { Category } from '../../../categories/data/category.models';
import { ProductFilters } from '../../components/product-filters/product-filters';
import { ProductApi } from '../../data/product.api';
import { Product } from '../../data/product.models';
import { ProductListStore } from '../../state/product-list.store';

@Component({
  selector: 'app-product-list',
  imports: [
    DataTable,
    PageHeader,
    SearchBox,
    ProductFilters,
    StatusChip,
    InrPipe,
    HasRoleDirective,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    RouterLink,
  ],
  templateUrl: './product-list.html',
  styleUrl: './product-list.scss',
  providers: [ProductListStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductList {
  protected readonly store = inject(ProductListStore);
  private readonly api = inject(ProductApi);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly auth = inject(AuthService);
  protected readonly perms = PERMISSIONS;

  protected readonly categories = toSignal(inject(CategoryApi).options().pipe(catchError(() => of<Category[]>([]))), {
    initialValue: [] as Category[],
  });

  private readonly statusTpl = viewChild.required<TemplateRef<CellContext<Product>>>('statusTpl');
  private readonly priceTpl = viewChild.required<TemplateRef<CellContext<Product>>>('priceTpl');
  private readonly actionsTpl = viewChild.required<TemplateRef<CellContext<Product>>>('actionsTpl');

  protected readonly columns = computed<ColumnDef<Product>[]>(() => [
    { key: 'sku', header: 'SKU', sortable: true },
    { key: 'name', header: 'Name', sortable: true },
    { key: 'category', header: 'Category', cell: (p) => p.category?.name ?? '—', hideOnMobile: true },
    { key: 'unit', header: 'Unit', hideOnMobile: true },
    { key: 'gstRate', header: 'GST', sortable: true, align: 'end', cell: (p) => `${p.gstRate}%`, hideOnMobile: true },
    { key: 'sellingPrice', header: 'Price', sortable: true, align: 'end', template: this.priceTpl() },
    { key: 'status', header: 'Status', sortable: true, template: this.statusTpl() },
    { key: 'actions', header: '', align: 'end', template: this.actionsTpl(), hideLabelOnMobile: true },
  ]);

  constructor() {
    syncListQueryWithUrl(this.store.query, [
      { key: 'categoryId', multi: true, type: 'number' },
      { key: 'status' },
      { key: 'sellingPrice_gte', type: 'number' },
      { key: 'sellingPrice_lte', type: 'number' },
      { key: 'lowStock', type: 'boolean' },
    ]);
  }

  onPage(e: PageEvent): void {
    this.store.setPage(e.pageIndex + 1, e.pageSize);
  }

  onSort(s: Sort): void {
    this.store.setSort(s.active, s.direction);
  }

  onFilters(filters: Record<string, FilterValue>): void {
    this.store.setFilters(filters);
  }

  open(p: Product): void {
    void this.router.navigate(['/products', p.id]);
  }

  remove(p: Product, event: Event): void {
    event.stopPropagation();
    const data: ConfirmDialogData = {
      title: 'Delete product?',
      message: `Delete product ${p.sku} — ${p.name}? This cannot be undone. Products with stock or orders cannot be deleted; mark them Discontinued instead.`,
      confirmText: 'Delete',
      destructive: true,
    };
    this.dialog
      .open(ConfirmDialog, { data, width: '440px' })
      .afterClosed()
      .pipe(
        filter((ok) => ok === true),
        switchMap(() => this.api.delete(p.id)),
      )
      .subscribe({
        next: () => {
          this.notify.success(`Product ${p.sku} deleted`);
          this.store.refresh();
        },
        error: () => undefined, // errorInterceptor shows the server reason (409)
      });
  }

  exportCsv(): void {
    downloadCsv(`products-page-${this.store.query().page}`, this.store.items(), [
      { header: 'SKU', value: (p) => p.sku },
      { header: 'Name', value: (p) => p.name },
      { header: 'Category', value: (p) => p.category?.name },
      { header: 'Unit', value: (p) => p.unit },
      { header: 'HSN', value: (p) => p.hsnCode },
      { header: 'GST %', value: (p) => p.gstRate },
      { header: 'Cost price', value: (p) => p.costPrice },
      { header: 'Selling price', value: (p) => p.sellingPrice },
      { header: 'MRP', value: (p) => p.mrp },
      { header: 'Reorder level', value: (p) => p.reorderLevel },
      { header: 'Status', value: (p) => p.status },
    ]);
  }

  protected canDelete(): boolean {
    return this.auth.hasAnyRole(this.perms.productsDelete);
  }
}
