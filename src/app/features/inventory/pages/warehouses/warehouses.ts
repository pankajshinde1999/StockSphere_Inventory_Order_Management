import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, TemplateRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { finalize, forkJoin } from 'rxjs';
import { CellContext, ColumnDef } from '../../../../shared/components/data-table/column-def';
import { DataTable } from '../../../../shared/components/data-table/data-table';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { StockApi, WarehouseApi } from '../../data/inventory.api';
import { Warehouse } from '../../data/inventory.models';

interface WarehouseRow extends Warehouse {
  onHand: number;
  reserved: number;
  skus: number;
  utilisation: number;
}

@Component({
  selector: 'app-warehouses-page',
  imports: [RouterLink, DecimalPipe, MatButtonModule, MatIconModule, MatProgressBarModule, DataTable, PageHeader],
  templateUrl: './warehouses.html',
  styleUrl: './warehouses.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WarehousesPage {
  private readonly warehouseApi = inject(WarehouseApi);
  private readonly stockApi = inject(StockApi);

  protected readonly rows = signal<WarehouseRow[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  private readonly utilTpl = viewChild.required<TemplateRef<CellContext<WarehouseRow>>>('utilTpl');
  private readonly linkTpl = viewChild.required<TemplateRef<CellContext<WarehouseRow>>>('linkTpl');

  protected readonly columns = computed<ColumnDef<WarehouseRow>[]>(() => [
    { key: 'code', header: 'Code' },
    { key: 'name', header: 'Name' },
    { key: 'city', header: 'City', cell: (w) => `${w.city}, ${w.state}`, hideOnMobile: true },
    { key: 'stateCode', header: 'GST state', align: 'center', hideOnMobile: true },
    { key: 'capacity', header: 'Capacity', align: 'end', cell: (w) => w.capacity.toLocaleString('en-IN') },
    { key: 'onHand', header: 'Units on hand', align: 'end', cell: (w) => w.onHand.toLocaleString('en-IN') },
    { key: 'skus', header: 'SKUs', align: 'end', hideOnMobile: true },
    { key: 'utilisation', header: 'Utilisation', template: this.utilTpl() },
    { key: 'actions', header: '', align: 'end', template: this.linkTpl(), hideLabelOnMobile: true },
  ]);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({ warehouses: this.warehouseApi.getAll({ _sort: 'code', _order: 'asc' }), stock: this.stockApi.getAll() })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ warehouses, stock }) =>
          this.rows.set(
            warehouses.map((w) => {
              const rows = stock.filter((s) => s.warehouseId === w.id);
              const onHand = rows.reduce((t, r) => t + r.onHand, 0);
              return {
                ...w,
                onHand,
                reserved: rows.reduce((t, r) => t + r.reserved, 0),
                skus: rows.filter((r) => r.onHand > 0).length,
                utilisation: w.capacity ? Math.min(100, (onHand / w.capacity) * 100) : 0,
              };
            }),
          ),
        error: () => this.error.set('Could not load warehouses'),
      });
  }
}
