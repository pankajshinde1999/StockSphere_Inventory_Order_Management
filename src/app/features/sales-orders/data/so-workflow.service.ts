import { Injectable } from '@angular/core';
import { inject } from '@angular/core';
import { Observable, map, switchMap } from 'rxjs';
import { InventoryService, StockChange } from '../../inventory/data/inventory.service';
import { SalesOrderApi } from './so.api';
import { SalesOrder, SoStatus, holdsReservation } from './so.models';

export const SO_NEXT: Record<SoStatus, readonly SoStatus[]> = {
  DRAFT: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PACKED', 'CANCELLED'],
  PACKED: ['DISPATCHED', 'CANCELLED'],
  DISPATCHED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export const canTransitionSo = (from: SoStatus, to: SoStatus): boolean => SO_NEXT[from].includes(to);

/**
 * SO lifecycle with stock effects (BR-10/11):
 *  confirm  -> reserved += qty
 *  dispatch -> onHand -= qty, reserved -= qty, OUT movement
 *  cancel (CONFIRMED/PACKED) -> reserved -= qty
 * The order is patched first so the server's credit-limit / stock checks run before stock changes.
 */
@Injectable({ providedIn: 'root' })
export class SoWorkflowService {
  private readonly api = inject(SalesOrderApi);
  private readonly inventory = inject(InventoryService);

  confirm(so: SalesOrder, override?: { reason: string }): Observable<SalesOrder> {
    const reserve: StockChange[] = so.items.map((l) => ({ productId: l.productId, warehouseId: so.warehouseId, onHandDelta: 0, reservedDelta: l.quantity }));
    return this.api
      .patch(so.id, {
        status: 'CONFIRMED',
        confirmedAt: new Date().toISOString(),
        creditOverride: !!override,
        creditOverrideReason: override?.reason ?? null,
      })
      .pipe(switchMap((u) => this.inventory.applyAll(reserve).pipe(map(() => u))));
  }

  pack(so: SalesOrder): Observable<SalesOrder> {
    return this.api.patch(so.id, { status: 'PACKED', packedAt: new Date().toISOString() });
  }

  dispatch(so: SalesOrder): Observable<SalesOrder> {
    const changes: StockChange[] = so.items.map((l) => ({
      productId: l.productId,
      warehouseId: so.warehouseId,
      onHandDelta: -l.quantity,
      reservedDelta: -l.quantity,
      movement: { type: 'OUT', quantity: l.quantity, referenceType: 'SO', referenceId: so.id, reason: null, remarks: `Dispatch ${so.soNumber}` },
    }));
    return this.api
      .patch(so.id, { status: 'DISPATCHED', dispatchedAt: new Date().toISOString() })
      .pipe(switchMap((u) => this.inventory.applyAll(changes).pipe(map(() => u))));
  }

  deliver(so: SalesOrder): Observable<SalesOrder> {
    return this.api.patch(so.id, { status: 'DELIVERED', deliveredAt: new Date().toISOString() });
  }

  cancel(so: SalesOrder, reason: string): Observable<SalesOrder> {
    const release: StockChange[] = holdsReservation(so.status)
      ? so.items.map((l) => ({ productId: l.productId, warehouseId: so.warehouseId, onHandDelta: 0, reservedDelta: -l.quantity }))
      : [];
    return this.api
      .patch(so.id, { status: 'CANCELLED', cancelReason: reason, cancelledAt: new Date().toISOString() })
      .pipe(switchMap((u) => this.inventory.applyAll(release).pipe(map(() => u))));
  }
}
