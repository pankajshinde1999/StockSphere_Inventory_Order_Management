import { Injectable, inject } from '@angular/core';
import { Observable, concatMap, forkJoin, from, of, switchMap, toArray } from 'rxjs';
import { NewMovement, StockMovement, StockRow } from './inventory.models';
import { StockApi, StockMovementApi } from './inventory.api';

export interface StockChange {
  productId: number;
  warehouseId: number;
  onHandDelta: number;
  reservedDelta: number;
  /** movement to record alongside the stock change (omit for pure reservations) */
  movement?: Omit<NewMovement, 'productId' | 'warehouseId'>;
}

export interface StockChangeResult {
  stock: StockRow;
  movement: StockMovement | null;
}

/**
 * Inventory "transactions". JSON Server has no transactions, so each change is
 * PATCH/POST /stock + POST /stockMovements (forkJoin), and multiple changes run sequentially (concatMap)
 * so two lines touching the same stock row never race. In the Express version this becomes a single
 * POST /inventory/adjustments call — the method signatures stay the same.
 */
@Injectable({ providedIn: 'root' })
export class InventoryService {
  private readonly stockApi = inject(StockApi);
  private readonly movementApi = inject(StockMovementApi);

  apply(change: StockChange): Observable<StockChangeResult> {
    return this.stockApi.find(change.productId, change.warehouseId).pipe(
      switchMap(([row]) => {
        const onHand = (row?.onHand ?? 0) + change.onHandDelta;
        const reserved = (row?.reserved ?? 0) + change.reservedDelta;
        const stock$ = row
          ? this.stockApi.patch(row.id, { onHand, reserved })
          : this.stockApi.create({ productId: change.productId, warehouseId: change.warehouseId, onHand, reserved });
        const movement$ = change.movement
          ? this.movementApi.create({ ...change.movement, productId: change.productId, warehouseId: change.warehouseId })
          : of(null);
        return forkJoin({ stock: stock$, movement: movement$ });
      }),
    );
  }

  applyAll(changes: StockChange[]): Observable<StockChangeResult[]> {
    if (!changes.length) return of([]);
    return from(changes).pipe(
      concatMap((c) => this.apply(c)),
      toArray(),
    );
  }

  /** Manual adjustment (DAMAGE, AUDIT_CORRECTION, EXPIRY, OTHER); quantity is signed. */
  adjust(input: { productId: number; warehouseId: number; quantity: number; reason: NewMovement['reason']; remarks: string | null }): Observable<StockChangeResult> {
    return this.apply({
      productId: input.productId,
      warehouseId: input.warehouseId,
      onHandDelta: input.quantity,
      reservedDelta: 0,
      movement: { type: 'ADJUSTMENT', quantity: input.quantity, referenceType: 'MANUAL', referenceId: null, reason: input.reason, remarks: input.remarks },
    });
  }

  /** Transfer between warehouses: OUT from source then IN to target (two movements). */
  transfer(input: { productId: number; fromWarehouseId: number; toWarehouseId: number; quantity: number; remarks: string | null }): Observable<StockChangeResult[]> {
    const base = { referenceType: 'TRANSFER' as const, referenceId: null, reason: null, remarks: input.remarks };
    return this.applyAll([
      { productId: input.productId, warehouseId: input.fromWarehouseId, onHandDelta: -input.quantity, reservedDelta: 0, movement: { ...base, type: 'TRANSFER_OUT', quantity: input.quantity } },
      { productId: input.productId, warehouseId: input.toWarehouseId, onHandDelta: input.quantity, reservedDelta: 0, movement: { ...base, type: 'TRANSFER_IN', quantity: input.quantity } },
    ]);
  }
}
