import { ChangeDetectionStrategy, Component, Injectable, TemplateRef, computed, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { filter, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { PERMISSIONS } from '../../../core/models';
import { NotificationService } from '../../../core/services/notification.service';
import { SettingsService } from '../../../core/services/settings.service';
import { ListStore } from '../../../core/state/list-store';
import { syncListQueryWithUrl } from '../../../core/state/url-sync';
import { ConfirmDialog, ConfirmDialogData } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { CellContext, ColumnDef } from '../../../shared/components/data-table/column-def';
import { DataTable } from '../../../shared/components/data-table/data-table';
import { PageHeader } from '../../../shared/components/page-header/page-header';
import { SearchBox } from '../../../shared/components/search-box/search-box';
import { HasRoleDirective } from '../../../shared/directives/has-role.directive';
import { CategoryDialog } from '../category-dialog/category-dialog';
import { CategoryApi } from '../data/category.api';
import { Category } from '../data/category.models';

@Injectable()
class CategoryListStore extends ListStore<Category> {
  constructor() {
    const api = inject(CategoryApi);
    // _embed=products gives the product count used to block deletes (BR-13)
    super((q) => api.list(q), { page: 1, pageSize: inject(SettingsService).pageSize(), sort: 'name', order: 'asc', search: '', filters: { _embed: 'products' } });
  }
}

@Component({
  selector: 'app-category-list',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatTooltipModule, DataTable, PageHeader, SearchBox, HasRoleDirective],
  templateUrl: './category-list.html',
  styleUrl: './category-list.scss',
  providers: [CategoryListStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryList {
  protected readonly store = inject(CategoryListStore);
  private readonly api = inject(CategoryApi);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly auth = inject(AuthService);
  protected readonly perms = PERMISSIONS;
  protected readonly canDelete = computed(() => this.auth.hasAnyRole(this.perms.categoriesDelete));

  private readonly countTpl = viewChild.required<TemplateRef<CellContext<Category>>>('countTpl');
  private readonly actionsTpl = viewChild.required<TemplateRef<CellContext<Category>>>('actionsTpl');

  protected readonly columns = computed<ColumnDef<Category>[]>(() => [
    { key: 'code', header: 'Code', sortable: true },
    { key: 'name', header: 'Name', sortable: true },
    { key: 'description', header: 'Description', hideOnMobile: true },
    { key: 'products', header: 'Products', align: 'end', template: this.countTpl() },
    { key: 'actions', header: '', align: 'end', template: this.actionsTpl(), hideLabelOnMobile: true },
  ]);

  constructor() {
    syncListQueryWithUrl(this.store.query);
  }

  onPage(e: PageEvent): void {
    this.store.setPage(e.pageIndex + 1, e.pageSize);
  }

  onSort(s: Sort): void {
    this.store.setSort(s.active, s.direction);
  }

  edit(category: Category | null): void {
    this.dialog
      .open(CategoryDialog, { data: category, width: '480px' })
      .afterClosed()
      .pipe(filter((c): c is Category => !!c))
      .subscribe(() => this.store.refresh());
  }

  remove(c: Category): void {
    const data: ConfirmDialogData = {
      title: 'Delete category?',
      message: `Delete category ${c.name} (${c.code})? This cannot be undone.`,
      confirmText: 'Delete',
      destructive: true,
    };
    this.dialog
      .open(ConfirmDialog, { data, width: '420px' })
      .afterClosed()
      .pipe(
        filter((ok) => ok === true),
        switchMap(() => this.api.delete(c.id)),
      )
      .subscribe({
        next: () => {
          this.notify.success(`Category ${c.name} deleted`);
          this.store.refresh();
        },
        error: () => undefined,
      });
  }
}
