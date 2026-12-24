import { Identifiable } from '../../../core/models';

export type AuditAction = 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export const AUDIT_ACTIONS: readonly AuditAction[] = ['POST', 'PUT', 'PATCH', 'DELETE'];

export const AUDIT_ENTITIES = [
  'products',
  'categories',
  'suppliers',
  'customers',
  'stock',
  'stockMovements',
  'purchaseOrders',
  'salesOrders',
  'users',
  'warehouses',
] as const;

export interface AuditLog extends Identifiable {
  entity: string;
  entityId: string | null;
  action: AuditAction;
  userId: number;
  userName: string;
  timestamp: string;
  summary?: string;
  reason?: string | null;
}

export const ACTION_LABELS: Record<AuditAction, string> = { POST: 'Created', PUT: 'Updated', PATCH: 'Changed', DELETE: 'Deleted' };
