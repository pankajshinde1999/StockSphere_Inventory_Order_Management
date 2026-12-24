import { RecordStatus, Role } from '../models';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  status: RecordStatus;
  phone?: string;
  defaultWarehouseId?: number | null;
}

export interface LoginResponse {
  accessToken: string;
  /** epoch millis */
  expiresAt: number;
  user: User;
}

export interface TokenPayload {
  sub: number;
  role: Role;
  exp: number;
}
