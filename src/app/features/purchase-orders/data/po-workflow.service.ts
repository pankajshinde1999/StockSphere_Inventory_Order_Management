import { Injectable, inject } from '@angular/core';
import { Observable, map, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { InventoryService, StockChange } from '../../inventory/data/inventory.service';
import { PurchaseOrderApi } from './po.api';
import { PoLine, PoStatus, PurchaseOrder, pendingQty } from './po.models';

/** PO status transitions (mirrors PO_TRANSITIONS in mock-api/server.js). */
export const PO_NEXT: Record<PoStatus, readonly PoStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'],
  PARTIALLY_RECEIVED: ['PARTIALLY_RECEIVED', 'RECEIVED', 'CLOSED'],
  RECEIVED: ['CLOSED'],
  REJECTED: [],
  CLOSED: [],
  CANCELLED: [],
};

export const canTransition = (from: PoStatus, to: PoStatus): boolean => PO_NEXT[from].includes(to);

/** BR-06: status after receiving. */
export function statusAfterReceipt(items: PoLine[]): PoStatus {
  return items.every((l) => pendingQty(l) === 0) ? 'RECEIVED' : 'PARTIALLY_RECEIVED';
}

/** Orchestrates PO lifecycle actions, including stock updates for goods receipt (GRN). */
@Injectable({ providedIn: 'root' })
export class PoWorkflowService {
  private readonly api = inject(PurchaseOrderApi);
  private readonly inventory = inject(InventoryService);
  private readonly auth = inject(AuthService);

  submit(po: PurchaseOrder): Observable<PurchaseOrder> {
    return this.api.patch(po.id, { status: 'SUBMITTED', submittedAt: new Date().toISOString() });
  }

  approve(po: PurchaseOrder): Observable<PurchaseOrder> {
    return this.api.patch(po.id, { status: 'APPROVED', approvedBy: this.auth.user()?.id ?? null, approvedAt: new Date().toISOString() });
  }

  reject(po: PurchaseOrder, reason: string): Observable<PurchaseOrder> {
    return this.api.patch(po.id, { status: 'REJECTED', rejectionReason: reason });
  }

  cancel(po: PurchaseOrder): Observable<PurchaseOrder> {
    return this.api.patch(po.id, { status: 'CANCELLED' });
  }

  close(po: PurchaseOrder): Observable<PurchaseOrder> {
    return this.api.patch(po.id, { status: 'CLOSED', closedAt: new Date().toISOString() });
  }

  /**
   * GRN: `received` maps lineNo -> quantity received now.
   * The PO is patched first (server validates quantities), then stock + IN movements are recorded.
   */
  receive(po: PurchaseOrder, received: Record<number, number>): Observable<PurchaseOrder> {
    const items = po.items.map((l) => {
      const qty = Math.min(Math.max(0, received[l.lineNo] ?? 0), pendingQty(l));
      return { ...l, receivedQty: (l.receivedQty ?? 0) + qty };
    });
    const changes: StockChange[] = po.items
      .map((l) => ({ line: l, qty: Math.min(Math.max(0, received[l.lineNo] ?? 0), pendingQty(l)) }))
      .filter((x) => x.qty > 0)
      .map(({ line, qty }) => ({
        productId: line.productId,
        warehouseId: po.warehouseId,
        onHandDelta: qty,
        reservedDelta: 0,
        movement: { type: 'IN', quantity: qty, referenceType: 'PO', referenceId: po.id, reason: null, remarks: `GRN for ${po.poNumber}` },
      }));
    const status = statusAfterReceipt(items);
    return this.api
      .patch(po.id, { items, status, receivedAt: new Date().toISOString() })
      .pipe(switchMap((updated) => this.inventory.applyAll(changes).pipe(map(() => updated))));
  }
}
