import { ChangeDetectionStrategy, Component, Injectable, TemplateRef, computed, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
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
import { StatusChip } from '../../../shared/components/status-chip/status-chip';
import { HasRoleDirective } from '../../../shared/directives/has-role.directive';
import { InrPipe } from '../../../shared/pipes/inr.pipe';
import { downloadCsv } from '../../../shared/utils/csv-export.util';
import { INDIAN_STATES } from '../../../shared/utils/indian-states';
import { AnyPartyApi, CustomerApi, SupplierApi, partyLabel } from '../data/party.api';
import { AnyParty, PartyKind } from '../data/party.models';

function apiFor(kind: PartyKind): AnyPartyApi {
  return kind === 'supplier' ? inject(SupplierApi) : inject(CustomerApi);
}

@Injectable()
class PartyListStore extends ListStore<AnyParty> {
  readonly kind: PartyKind;
  constructor() {
    const kind = (inject(ActivatedRoute).snapshot.data['kind'] as PartyKind) ?? 'supplier';
    const api = apiFor(kind);
    super((q) => api.list(q), { page: 1, pageSize: inject(SettingsService).pageSize(), sort: 'name', order: 'asc', search: '', filters: {} });
    this.kind = kind;
  }
}

@Component({
  selector: 'app-party-list',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    MatTooltipModule,
    DataTable,
    PageHeader,
    SearchBox,
    StatusChip,
    HasRoleDirective,
    InrPipe,
  ],
  templateUrl: './party-list.html',
  styleUrl: './party-list.scss',
  providers: [PartyListStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartyList {
  protected readonly store = inject(PartyListStore);
  protected readonly kind = this.store.kind;
  private readonly api = apiFor(this.kind);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly auth = inject(AuthService);

  protected readonly perms = PERMISSIONS;
  protected readonly states = INDIAN_STATES;
  protected readonly title = partyLabel(this.kind, true);
  protected readonly singular = partyLabel(this.kind);
  protected readonly isCustomer = this.kind === 'customer';
  protected readonly canDelete = computed(() => this.auth.hasAnyRole(this.perms.partiesDelete));

  protected readonly filters = inject(NonNullableFormBuilder).group({ stateCode: [''], status: [''] });

  private readonly statusTpl = viewChild.required<TemplateRef<CellContext<AnyParty>>>('statusTpl');
  private readonly creditTpl = viewChild.required<TemplateRef<CellContext<AnyParty>>>('creditTpl');
  private readonly actionsTpl = viewChild.required<TemplateRef<CellContext<AnyParty>>>('actionsTpl');

  protected readonly columns = computed<ColumnDef<AnyParty>[]>(() => [
    { key: 'name', header: 'Name', sortable: true },
    { key: 'gstin', header: 'GSTIN', sortable: true, cell: (p) => p.gstin || '—' },
    { key: 'city', header: 'Location', cell: (p) => `${p.address.city}, ${p.address.state}` },
    { key: 'contactPerson', header: 'Contact', hideOnMobile: true, cell: (p) => `${p.contactPerson} · ${p.phone}` },
    { key: 'paymentTermsDays', header: 'Terms', sortable: true, align: 'end', hideOnMobile: true, cell: (p) => `${p.paymentTermsDays} d` },
    ...(this.isCustomer ? [{ key: 'credit', header: 'Outstanding / limit', align: 'end' as const, template: this.creditTpl() }] : []),
    { key: 'status', header: 'Status', sortable: true, template: this.statusTpl() },
    { key: 'actions', header: '', align: 'end', template: this.actionsTpl(), hideLabelOnMobile: true },
  ]);

  constructor() {
    syncListQueryWithUrl(this.store.query, [{ key: 'address.stateCode' }, { key: 'status' }]);
    const f = this.store.query().filters ?? {};
    this.filters.setValue(
      { stateCode: typeof f['address.stateCode'] === 'string' ? f['address.stateCode'] : '', status: typeof f['status'] === 'string' ? f['status'] : '' },
      { emitEvent: false },
    );
    this.filters.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        const v = this.filters.getRawValue();
        this.store.setFilters({ 'address.stateCode': v.stateCode, status: v.status });
      });
  }

  onPage(e: PageEvent): void {
    this.store.setPage(e.pageIndex + 1, e.pageSize);
  }

  onSort(s: Sort): void {
    this.store.setSort(s.active, s.direction);
  }

  open(p: AnyParty): void {
    void this.router.navigate([this.kind === 'supplier' ? '/suppliers' : '/customers', p.id]);
  }

  remove(p: AnyParty, event: Event): void {
    event.stopPropagation();
    const data: ConfirmDialogData = {
      title: `Delete ${this.singular.toLowerCase()}?`,
      message: `Delete ${p.name}? This cannot be undone. Records with orders cannot be deleted — mark them Inactive instead.`,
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
          this.notify.success(`${p.name} deleted`);
          this.store.refresh();
        },
        error: () => undefined,
      });
  }

  exportCsv(): void {
    downloadCsv(`${this.kind}s-page-${this.store.query().page}`, this.store.items(), [
      { header: 'Name', value: (p) => p.name },
      { header: 'GSTIN', value: (p) => p.gstin },
      { header: 'PAN', value: (p) => p.pan },
      { header: 'Contact', value: (p) => p.contactPerson },
      { header: 'Phone', value: (p) => p.phone },
      { header: 'Email', value: (p) => p.email },
      { header: 'City', value: (p) => p.address.city },
      { header: 'State', value: (p) => p.address.state },
      { header: 'Pincode', value: (p) => p.address.pincode },
      { header: 'Payment terms (days)', value: (p) => p.paymentTermsDays },
      ...(this.isCustomer
        ? [
            { header: 'Credit limit', value: (p: AnyParty) => p.creditLimit },
            { header: 'Outstanding', value: (p: AnyParty) => p.outstanding },
          ]
        : []),
      { header: 'Status', value: (p) => p.status },
    ]);
  }
}
