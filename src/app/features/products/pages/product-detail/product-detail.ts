import { DatePipe, NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { catchError, filter, finalize, forkJoin, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { PERMISSIONS } from '../../../../core/models';
import { NotificationService } from '../../../../core/services/notification.service';
import { ConfirmDialog, ConfirmDialogData } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { StatusChip } from '../../../../shared/components/status-chip/status-chip';
import { HasRoleDirective } from '../../../../shared/directives/has-role.directive';
import { EnumLabelPipe } from '../../../../shared/pipes/enum-label.pipe';
import { InrPipe } from '../../../../shared/pipes/inr.pipe';
import { StockAdjustDialog, StockAdjustDialogData } from '../../../inventory/components/stock-adjust-dialog/stock-adjust-dialog';
import { StockApi, StockMovementApi, WarehouseApi } from '../../../inventory/data/inventory.api';
import { StockMovement, StockRow, availableOf, signedQuantity } from '../../../inventory/data/inventory.models';
import { ProductApi } from '../../data/product.api';
import { Product } from '../../data/product.models';

@Component({
  selector: 'app-product-detail',
  imports: [
    RouterLink,
    DatePipe,
    NgOptimizedImage,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatTooltipModule,
    PageHeader,
    StatusChip,
    EmptyState,
    HasRoleDirective,
    InrPipe,
    EnumLabelPipe,
  ],
  templateUrl: './product-detail.html',
  styleUrl: './product-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductDetail {
  private readonly api = inject(ProductApi);
  private readonly stockApi = inject(StockApi);
  private readonly movementApi = inject(StockMovementApi);
  private readonly warehouseApi = inject(WarehouseApi);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  readonly id = input.required<string>();
  protected readonly perms = PERMISSIONS;

  protected readonly product = signal<Product | null>(null);
  protected readonly stock = signal<StockRow[]>([]);
  protected readonly movements = signal<StockMovement[]>([]);
  protected readonly deleteBlocker = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly totals = computed(() =>
    this.stock().reduce((t, r) => ({ onHand: t.onHand + r.onHand, reserved: t.reserved + r.reserved, available: t.available + availableOf(r) }), {
      onHand: 0,
      reserved: 0,
      available: 0,
    }),
  );
  protected readonly isLow = computed(() => {
    const p = this.product();
    return !!p && this.totals().available < p.reorderLevel;
  });
  protected readonly canDelete = computed(() => this.auth.hasAnyRole(this.perms.productsDelete));
  protected readonly signed = signedQuantity;
  protected readonly available = availableOf;

  constructor() {
    effect(() => {
      const id = Number(this.id());
      untracked(() => this.load(id));
    });
  }

  load(id = Number(this.id())): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      product: this.api.getById(id, ['category']),
      stock: this.stockApi.forProduct(id),
      movements: this.movementApi.recentForProduct(id, 20),
      deletable: this.canDelete() ? this.api.deletable(id).pipe(catchError(() => of(null))) : of(null),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (r) => {
          this.product.set(r.product);
          this.stock.set(r.stock);
          this.movements.set(r.movements);
          this.deleteBlocker.set(r.deletable && !r.deletable.deletable ? r.deletable.reason : null);
        },
        error: () => this.error.set('Product could not be loaded.'),
      });
  }

  adjust(): void {
    const product = this.product();
    if (!product) return;
    this.warehouseApi.options().subscribe((warehouses) => {
      const data: StockAdjustDialogData = { product, stock: this.stock(), warehouses };
      this.dialog
        .open(StockAdjustDialog, { data, width: '520px' })
        .afterClosed()
        .pipe(filter((ok) => ok === true))
        .subscribe(() => this.load());
    });
  }

  discontinue(): void {
    const p = this.product();
    if (!p) return;
    const data: ConfirmDialogData = {
      title: 'Discontinue product?',
      message: `${p.sku} will be marked DISCONTINUED and hidden from order forms. Stock history is kept.`,
      confirmText: 'Discontinue',
      destructive: true,
    };
    this.dialog
      .open(ConfirmDialog, { data, width: '420px' })
      .afterClosed()
      .pipe(
        filter((ok) => ok === true),
        switchMap(() => this.api.patch(p.id, { status: 'DISCONTINUED' })),
      )
      .subscribe({
        next: () => {
          this.notify.success(`${p.sku} discontinued`);
          this.load();
        },
        error: () => undefined,
      });
  }

  remove(): void {
    const p = this.product();
    if (!p) return;
    const data: ConfirmDialogData = {
      title: 'Delete product?',
      message: `Delete product ${p.sku}? This cannot be undone.`,
      confirmText: 'Delete',
      destructive: true,
    };
    this.dialog
      .open(ConfirmDialog, { data, width: '420px' })
      .afterClosed()
      .pipe(
        filter((ok) => ok === true),
        switchMap(() => this.api.delete(p.id)),
      )
      .subscribe({
        next: () => {
          this.notify.success(`Product ${p.sku} deleted`);
          void this.router.navigate(['/products']);
        },
        error: () => undefined,
      });
  }
}
