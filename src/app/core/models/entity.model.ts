export interface Identifiable {
  id: number;
}

export interface Auditable {
  createdAt?: string;
  createdBy?: number;
  createdByName?: string;
  updatedAt?: string;
  updatedBy?: number;
}

export type RecordStatus = 'ACTIVE' | 'INACTIVE';
