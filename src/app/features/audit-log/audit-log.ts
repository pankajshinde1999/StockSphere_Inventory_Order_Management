import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, Injectable, TemplateRef, computed, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { SettingsService } from '../../core/services/settings.service';
import { ListStore } from '../../core/state/list-store';
import { syncListQueryWithUrl } from '../../core/state/url-sync';
import { CellContext, ColumnDef } from '../../shared/components/data-table/column-def';
import { DataTable } from '../../shared/components/data-table/data-table';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { SearchBox } from '../../shared/components/search-box/search-box';
import { StatusChip } from '../../shared/components/status-chip/status-chip';
import { downloadCsv } from '../../shared/utils/csv-export.util';
import { AuditLogApi } from './data/audit.api';
import { ACTION_LABELS, AUDIT_ACTIONS, AUDIT_ENTITIES, AuditLog } from './data/audit.models';

@Injectable()
class AuditLogStore extends ListStore<AuditLog> {
  constructor() {
    const api = inject(AuditLogApi);
    super((q) => api.list(q), { page: 1, pageSize: inject(SettingsService).pageSize(), sort: 'timestamp', order: 'desc', search: '', filters: {} });
  }
}

/** Read-only, paginated audit trail written by the API on every POST/PUT/PATCH/DELETE. */
@Component({
  selector: 'app-audit-log',
  imports: [ReactiveFormsModule, DatePipe, MatButtonModule, MatIconModule, MatFormFieldModule, MatSelectModule, DataTable, PageHeader, SearchBox, StatusChip],
  templateUrl: './audit-log.html',
  styleUrl: './audit-log.scss',
  providers: [AuditLogStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditLogPage {
  protected readonly store = inject(AuditLogStore);
  protected readonly entities = AUDIT_ENTITIES;
  protected readonly actions = AUDIT_ACTIONS;
  protected readonly actionLabels = ACTION_LABELS;
  protected readonly filters = inject(NonNullableFormBuilder).group({ entity: [''], action: [''] });

  private readonly timeTpl = viewChild.required<TemplateRef<CellContext<AuditLog>>>('timeTpl');
  private readonly actionTpl = viewChild.required<TemplateRef<CellContext<AuditLog>>>('actionTpl');

  protected readonly columns = computed<ColumnDef<AuditLog>[]>(() => [
    { key: 'timestamp', header: 'When', sortable: true, template: this.timeTpl() },
    { key: 'userName', header: 'User', sortable: true },
    { key: 'action', header: 'Action', sortable: true, template: this.actionTpl() },
    { key: 'entity', header: 'Entity', sortable: true, cell: (a) => `${a.entity}${a.entityId ? ' #' + a.entityId : ''}` },
    { key: 'summary', header: 'Summary', cell: (a) => a.summary ?? '—', hideOnMobile: true },
    { key: 'reason', header: 'Reason', cell: (a) => a.reason ?? '—', hideOnMobile: true },
  ]);

  constructor() {
    syncListQueryWithUrl(this.store.query, [{ key: 'entity' }, { key: 'action' }]);
    const f = this.store.query().filters ?? {};
    this.filters.setValue({ entity: typeof f['entity'] === 'string' ? f['entity'] : '', action: typeof f['action'] === 'string' ? f['action'] : '' }, { emitEvent: false });
    this.filters.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.store.setFilters(this.filters.getRawValue()));
  }

  protected actionLabel(action: string): string {
    return (this.actionLabels as Record<string, string>)[action] ?? action;
  }

  onPage(e: PageEvent): void {
    this.store.setPage(e.pageIndex + 1, e.pageSize);
  }

  onSort(s: Sort): void {
    this.store.setSort(s.active, s.direction);
  }

  exportCsv(): void {
    downloadCsv(`audit-log-page-${this.store.query().page}`, this.store.items(), [
      { header: 'Timestamp', value: (a) => a.timestamp },
      { header: 'User', value: (a) => a.userName },
      { header: 'Action', value: (a) => a.action },
      { header: 'Entity', value: (a) => a.entity },
      { header: 'Entity id', value: (a) => a.entityId },
      { header: 'Summary', value: (a) => a.summary },
      { header: 'Reason', value: (a) => a.reason },
    ]);
  }
}
