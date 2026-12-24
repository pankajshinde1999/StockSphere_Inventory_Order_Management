import { Auditable, Identifiable, RecordStatus } from '../../../core/models';

export type PartyKind = 'supplier' | 'customer';

export const PAYMENT_TERMS = [0, 7, 15, 30, 45, 60, 90] as const;

export interface Address {
  line1: string;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
}

export interface Party extends Identifiable, Auditable {
  name: string;
  gstin: string;
  pan: string;
  contactPerson: string;
  phone: string;
  email: string;
  paymentTermsDays: number;
  status: RecordStatus;
  address: Address;
}

export type Supplier = Party;

export interface Customer extends Party {
  creditLimit: number;
  outstanding: number;
}

/** Supplier and customer records share one shape; `creditLimit`/`outstanding` exist on customers only. */
export type AnyParty = Party & Partial<Pick<Customer, 'creditLimit' | 'outstanding'>>;
