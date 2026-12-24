import { BreakpointObserver } from '@angular/cdk/layout';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSortModule, Sort, SortDirection } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { map } from 'rxjs';
import { PAGE_SIZE_OPTIONS } from '../../../core/models';
import { EmptyState } from '../empty-state/empty-state';
import { ColumnDef } from './column-def';

/**
 * Generic server-driven table (open/closed: screens configure it with ColumnDefs and cell templates,
 * they never edit it). Switches to a card list under 768 px (FR-15).
 */
@Component({
  selector: 'app-data-table',
  imports: [MatTableModule, MatPaginatorModule, MatSortModule, MatProgressBarModule, NgTemplateOutlet, EmptyState],
  templateUrl: './data-table.html',
  styleUrl: './data-table.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataTable<T extends { id: number | string }> {
  readonly columns = input.required<ColumnDef<T>[]>();
  readonly rows = input.required<T[]>();
  readonly total = input(0);
  readonly page = input(1);
  readonly pageSize = input(10);
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly sortActive = input<string | undefined>('');
  readonly sortDirection = input<SortDirection | undefined>('');
  readonly clickable = input(false);
  readonly paginate = input(true);
  readonly emptyTitle = input('No records found');
  readonly emptySubtitle = input<string | null>('Try changing the search or filters');
  readonly ariaLabel = input('Data table');

  readonly pageChange = output<PageEvent>();
  readonly sortChange = output<Sort>();
  readonly rowClick = output<T>();
  readonly retry = output<void>();

  protected readonly pageSizeOptions = [...PAGE_SIZE_OPTIONS];
  protected readonly isMobile = toSignal(
    inject(BreakpointObserver)
      .observe('(max-width: 767.98px)')
      .pipe(map((r) => r.matches)),
    { initialValue: false },
  );
  protected readonly displayedColumns = computed(() => this.columns().map((c) => c.key));
  protected readonly trackById = (_: number, row: T) => row.id;

  protected cellClass(col: ColumnDef<T>): string {
    return `align-${col.align ?? 'start'}${col.hideOnMobile ? ' hide-mobile' : ''}`;
  }

  protected text(col: ColumnDef<T>, row: T): string | number | null | undefined {
    if (col.cell) return col.cell(row);
    const value = (row as Record<string, unknown>)[col.key];
    return typeof value === 'string' || typeof value === 'number' ? value : null;
  }

  protected onRowClick(row: T): void {
    if (this.clickable()) this.rowClick.emit(row);
  }

  protected onRowKey(event: KeyboardEvent, row: T): void {
    if (this.clickable() && (event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) {
      event.preventDefault();
      this.rowClick.emit(row);
    }
  }
}
