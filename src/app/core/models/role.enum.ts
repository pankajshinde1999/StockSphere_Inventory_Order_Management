export type Role = 'ADMIN' | 'MANAGER' | 'STAFF' | 'VIEWER';

export const ROLES: readonly Role[] = ['ADMIN', 'MANAGER', 'STAFF', 'VIEWER'];

const WRITERS: readonly Role[] = ['ADMIN', 'MANAGER', 'STAFF'];
const MANAGERS: readonly Role[] = ['ADMIN', 'MANAGER'];
const ADMIN: readonly Role[] = ['ADMIN'];

/** Single source of truth for UI permissions (mirrors the matrix in mock-api/server.js). */
export const PERMISSIONS = {
  productsWrite: MANAGERS,
  productsDelete: ADMIN,
  categoriesWrite: MANAGERS,
  categoriesDelete: ADMIN,
  partiesWrite: WRITERS,
  partiesDelete: ADMIN,
  poCreate: WRITERS,
  poApprove: MANAGERS,
  poReceive: WRITERS,
  poClose: MANAGERS,
  soCreate: WRITERS,
  stockAdjust: MANAGERS,
  users: ADMIN,
  audit: MANAGERS,
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

/** BR-08: maximum sales-order discount by role. */
export const DISCOUNT_LIMITS: Record<Role, number> = { ADMIN: 40, MANAGER: 25, STAFF: 10, VIEWER: 0 };
