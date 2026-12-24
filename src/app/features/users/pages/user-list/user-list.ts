import { ChangeDetectionStrategy, Component, Injectable, TemplateRef, computed, inject, viewChild } from '@angular/core';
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
import { catchError, filter, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { ROLES } from '../../../../core/models';
import { NotificationService } from '../../../../core/services/notification.service';
import { SettingsService } from '../../../../core/services/settings.service';
import { ListStore } from '../../../../core/state/list-store';
import { syncListQueryWithUrl } from '../../../../core/state/url-sync';
import { ConfirmDialog, ConfirmDialogData } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { CellContext, ColumnDef } from '../../../../shared/components/data-table/column-def';
import { DataTable } from '../../../../shared/components/data-table/data-table';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { SearchBox } from '../../../../shared/components/search-box/search-box';
import { StatusChip } from '../../../../shared/components/status-chip/status-chip';
import { EnumLabelPipe } from '../../../../shared/pipes/enum-label.pipe';
import { WarehouseApi } from '../../../inventory/data/inventory.api';
import { Warehouse } from '../../../inventory/data/inventory.models';
import { UserApi } from '../../data/user.api';
import { AppUser } from '../../data/user.models';

@Injectable()
class UserListStore extends ListStore<AppUser> {
  constructor() {
    const api = inject(UserApi);
    super((q) => api.list(q), { page: 1, pageSize: inject(SettingsService).pageSize(), sort: 'name', order: 'asc', search: '', filters: {} });
  }
}

@Component({
  selector: 'app-user-list',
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
    EnumLabelPipe,
  ],
  templateUrl: './user-list.html',
  styleUrl: './user-list.scss',
  providers: [UserListStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserList {
  protected readonly store = inject(UserListStore);
  private readonly api = inject(UserApi);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  protected readonly currentUserId = inject(AuthService).user()?.id;
  protected readonly roles = ROLES;
  private readonly warehouses = toSignal(inject(WarehouseApi).options().pipe(catchError(() => of<Warehouse[]>([]))), { initialValue: [] as Warehouse[] });

  protected readonly filters = inject(NonNullableFormBuilder).group({ role: [''], status: [''] });

  private readonly roleTpl = viewChild.required<TemplateRef<CellContext<AppUser>>>('roleTpl');
  private readonly statusTpl = viewChild.required<TemplateRef<CellContext<AppUser>>>('statusTpl');
  private readonly actionsTpl = viewChild.required<TemplateRef<CellContext<AppUser>>>('actionsTpl');

  protected readonly columns = computed<ColumnDef<AppUser>[]>(() => [
    { key: 'name', header: 'Name', sortable: true },
    { key: 'email', header: 'Email', sortable: true },
    { key: 'phone', header: 'Phone', hideOnMobile: true },
    { key: 'role', header: 'Role', sortable: true, template: this.roleTpl() },
    { key: 'defaultWarehouseId', header: 'Default warehouse', hideOnMobile: true, cell: (u) => this.warehouses().find((w) => w.id === u.defaultWarehouseId)?.code ?? '—' },
    { key: 'status', header: 'Status', sortable: true, template: this.statusTpl() },
    { key: 'actions', header: '', align: 'end', template: this.actionsTpl(), hideLabelOnMobile: true },
  ]);

  constructor() {
    syncListQueryWithUrl(this.store.query, [{ key: 'role' }, { key: 'status' }]);
    const f = this.store.query().filters ?? {};
    this.filters.setValue({ role: typeof f['role'] === 'string' ? f['role'] : '', status: typeof f['status'] === 'string' ? f['status'] : '' }, { emitEvent: false });
    this.filters.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.store.setFilters(this.filters.getRawValue()));
  }

  onPage(e: PageEvent): void {
    this.store.setPage(e.pageIndex + 1, e.pageSize);
  }

  onSort(s: Sort): void {
    this.store.setSort(s.active, s.direction);
  }

  open(u: AppUser): void {
    void this.router.navigate(['/users', u.id]);
  }

  toggleStatus(u: AppUser, event: Event): void {
    event.stopPropagation();
    const activate = u.status !== 'ACTIVE';
    const data: ConfirmDialogData = {
      title: activate ? 'Activate user?' : 'Deactivate user?',
      message: activate ? `${u.name} will be able to sign in again.` : `${u.name} will be signed out and can no longer sign in.`,
      confirmText: activate ? 'Activate' : 'Deactivate',
      destructive: !activate,
    };
    this.dialog
      .open(ConfirmDialog, { data, width: '420px' })
      .afterClosed()
      .pipe(
        filter((ok) => ok === true),
        switchMap(() => this.api.patch(u.id, { status: activate ? 'ACTIVE' : 'INACTIVE' })),
      )
      .subscribe({
        next: () => {
          this.notify.success(`${u.name} ${activate ? 'activated' : 'deactivated'}`);
          this.store.refresh();
        },
        error: () => undefined,
      });
  }
}
