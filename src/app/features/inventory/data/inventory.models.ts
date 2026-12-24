import { Identifiable } from '../../../core/models';
import { Product } from '../../products/data/product.models';

export interface Warehouse extends Identifiable {
  code: string;
  name: string;
  city: string;
  state: string;
  stateCode: string;
  capacity: number;
}

export interface StockRow extends Identifiable {
  productId: number;
  warehouseId: number;
  onHand: number;
  reserved: number;
  product?: Product;
  warehouse?: Warehouse;
}

export type MovementType = 'IN' | 'OUT' | 'ADJUSTMENT' | 'TRANSFER_IN' | 'TRANSFER_OUT';
export const MOVEMENT_TYPES: readonly MovementType[] = ['IN', 'OUT', 'ADJUSTMENT', 'TRANSFER_IN', 'TRANSFER_OUT'];

export type ReferenceType = 'PO' | 'SO' | 'MANUAL' | 'TRANSFER' | 'OPENING';

export type AdjustmentReason = 'DAMAGE' | 'AUDIT_CORRECTION' | 'EXPIRY' | 'OTHER';
export const ADJUSTMENT_REASONS: readonly AdjustmentReason[] = ['DAMAGE', 'AUDIT_CORRECTION', 'EXPIRY', 'OTHER'];

export interface StockMovement extends Identifiable {
  productId: number;
  warehouseId: number;
  type: MovementType;
  /** positive for IN/OUT/TRANSFER_*, signed for ADJUSTMENT */
  quantity: number;
  referenceType: ReferenceType;
  referenceId: number | null;
  reason: AdjustmentReason | null;
  remarks?: string | null;
  createdBy?: number;
  createdByName?: string;
  createdAt?: string;
  product?: Product;
  warehouse?: Warehouse;
}

export type NewMovement = Omit<StockMovement, 'id' | 'product' | 'warehouse' | 'createdBy' | 'createdByName' | 'createdAt'>;

/** Signed effect of a movement on on-hand quantity. */
export function signedQuantity(m: Pick<StockMovement, 'type' | 'quantity'>): number {
  return m.type === 'OUT' || m.type === 'TRANSFER_OUT' ? -Math.abs(m.quantity) : m.type === 'ADJUSTMENT' ? m.quantity : Math.abs(m.quantity);
}

/** BR-01 */
export const availableOf = (row: Pick<StockRow, 'onHand' | 'reserved'> | undefined | null): number =>
  row ? row.onHand - row.reserved : 0;
