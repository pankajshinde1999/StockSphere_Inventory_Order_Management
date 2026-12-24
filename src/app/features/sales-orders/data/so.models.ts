import { Auditable, Identifiable } from '../../../core/models';
import { TaxType } from '../../../shared/utils/gst.util';
import { Customer } from '../../parties/data/party.models';
import { Warehouse } from '../../inventory/data/inventory.models';

export type SoStatus = 'DRAFT' | 'CONFIRMED' | 'PACKED' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED';
export const SO_STATUSES: readonly SoStatus[] = ['DRAFT', 'CONFIRMED', 'PACKED', 'DISPATCHED', 'DELIVERED', 'CANCELLED'];

export interface SoLine {
  lineNo: number;
  productId: number;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  discountPct: number;
  gstRate: number;
}

export interface SalesOrder extends Identifiable, Auditable {
  soNumber: string;
  customerId: number;
  warehouseId: number;
  status: SoStatus;
  orderDate: string;
  deliveryDate: string;
  notes: string;
  items: SoLine[];
  subtotal: number;
  taxType: TaxType;
  taxAmount: number;
  grandTotal: number;
  creditOverride: boolean;
  creditOverrideReason: string | null;
  cancelReason: string | null;
  confirmedAt?: string | null;
  packedAt?: string | null;
  dispatchedAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
  customer?: Customer;
  warehouse?: Warehouse;
}

export type SoInput = Omit<SalesOrder, 'id' | 'customer' | 'warehouse'>;

/** Stock is reserved while an order is CONFIRMED or PACKED (BR-10/11). */
export const holdsReservation = (status: SoStatus): boolean => status === 'CONFIRMED' || status === 'PACKED';

/** BR-09 */
export function exceedsCredit(customer: { outstanding: number; creditLimit: number } | null | undefined, orderTotal: number): boolean {
  return !!customer && customer.outstanding + orderTotal > customer.creditLimit;
}
