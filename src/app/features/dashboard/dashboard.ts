import { DatePipe } from '@angular/common';
import { HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { SKIP_ERROR_TOAST } from '../../core/interceptors/http-context.tokens';
import { PERMISSIONS } from '../../core/models';
import { EmptyState } from '../../shared/components/empty-state/empty-state';
import { KpiCard } from '../../shared/components/kpi-card/kpi-card';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { StatusChip } from '../../shared/components/status-chip/status-chip';
import { HasRoleDirective } from '../../shared/directives/has-role.directive';
import { InrPipe } from '../../shared/pipes/inr.pipe';
import { StockMovementApi } from '../inventory/data/inventory.api';
import { StockMovement, signedQuantity } from '../inventory/data/inventory.models';
import { SalesChart } from './components/sales-chart/sales-chart';
import { DashboardApi, DashboardKpis, LowStockRow } from './data/dashboard.api';

/** Each widget has its own state, so one failing call never blanks the whole dashboard. */
export type Widget<T> = { status: 'loading' } | { status: 'ok'; data: T } | { status: 'error' };

function widget<T>(source: Observable<T>): Observable<Widget<T>> {
  return source.pipe(
    map((data): Widget<T> => ({ status: 'ok', data })),
    catchError(() => of<Widget<T>>({ status: 'error' })),
  );
}

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, DatePipe, MatButtonModule, MatIconModule, MatProgressBarModule, PageHeader, KpiCard, EmptyState, StatusChip, HasRoleDirective, InrPipe, SalesChart],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard {
  private readonly api = inject(DashboardApi);
  private readonly movementApi = inject(StockMovementApi);
  protected readonly user = inject(AuthService).user;
  protected readonly perms = PERMISSIONS;
  protected readonly signed = signedQuantity;

  protected readonly kpis = signal<Widget<DashboardKpis>>({ status: 'loading' });
  protected readonly lowStock = signal<Widget<LowStockRow[]>>({ status: 'loading' });
  protected readonly movements = signal<Widget<StockMovement[]>>({ status: 'loading' });

  protected readonly kpiData = computed(() => {
    const k = this.kpis();
    return k.status === 'ok' ? k.data : null;
  });
  protected readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });

  constructor() {
    this.loadAll();
  }

  /** All widgets load in parallel; each pipe catches its own error. */
  loadAll(): void {
    this.kpis.set({ status: 'loading' });
    this.lowStock.set({ status: 'loading' });
    this.movements.set({ status: 'loading' });
    forkJoin({
      kpis: widget(this.api.kpis()),
      lowStock: widget(this.api.lowStock(10)),
      movements: widget(this.recentMovements()),
    }).subscribe((r) => {
      this.kpis.set(r.kpis);
      this.lowStock.set(r.lowStock);
      this.movements.set(r.movements);
    });
  }

  reloadKpis(): void {
    this.kpis.set({ status: 'loading' });
    widget(this.api.kpis()).subscribe((w) => this.kpis.set(w));
  }

  reloadLowStock(): void {
    this.lowStock.set({ status: 'loading' });
    widget(this.api.lowStock(10)).subscribe((w) => this.lowStock.set(w));
  }

  reloadMovements(): void {
    this.movements.set({ status: 'loading' });
    widget(this.recentMovements()).subscribe((w) => this.movements.set(w));
  }

  private recentMovements(): Observable<StockMovement[]> {
    return this.movementApi.getAll(
      { _sort: 'createdAt,id', _order: 'desc,desc', _limit: 10, _expand: ['product', 'warehouse'] },
      new HttpContext().set(SKIP_ERROR_TOAST, true),
    );
  }
}
