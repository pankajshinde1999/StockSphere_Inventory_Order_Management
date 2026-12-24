import { Auditable, Identifiable } from '../../../core/models';
import { TaxType } from '../../../shared/utils/gst.util';
import { Supplier } from '../../parties/data/party.models';
import { Warehouse } from '../../inventory/data/inventory.models';

export type PoStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CLOSED' | 'REJECTED' | 'CANCELLED';
export const PO_STATUSES: readonly PoStatus[] = ['DRAFT', 'SUBMITTED', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CLOSED', 'REJECTED', 'CANCELLED'];

export interface PoLine {
  lineNo: number;
  productId: number;
  productName: string;
  sku: string;
  quantity: number;
  receivedQty: number;
  unitCost: number;
  gstRate: number;
}

export interface PurchaseOrder extends Identifiable, Auditable {
  poNumber: string;
  supplierId: number;
  warehouseId: number;
  status: PoStatus;
  orderDate: string;
  expectedDate: string;
  notes: string;
  items: PoLine[];
  subtotal: number;
  taxType: TaxType;
  taxAmount: number;
  grandTotal: number;
  submittedAt?: string | null;
  approvedBy?: number | null;
  approvedAt?: string | null;
  rejectionReason?: string | null;
  receivedAt?: string | null;
  closedAt?: string | null;
  supplier?: Supplier;
  warehouse?: Warehouse;
}

export type PoInput = Omit<PurchaseOrder, 'id' | 'supplier' | 'warehouse'>;

export const pendingQty = (l: PoLine): number => Math.max(0, l.quantity - (l.receivedQty ?? 0));
