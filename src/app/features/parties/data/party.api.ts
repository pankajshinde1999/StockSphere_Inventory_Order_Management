import { Injectable } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../core/http/base-api.service';
import { SKIP_LOADER } from '../../../core/interceptors/http-context.tokens';
import { AnyParty, Customer, PartyKind, Supplier } from './party.models';

export abstract class PartyApi<T extends AnyParty> extends BaseApiService<T> {
  /** BR-14: only ACTIVE parties are offered in order forms. */
  activeOptions(): Observable<T[]> {
    return this.getAll({ status: 'ACTIVE', _sort: 'name', _order: 'asc' });
  }

  search(term: string, limit = 10): Observable<T[]> {
    return this.list(
      { page: 1, pageSize: limit, sort: 'name', order: 'asc', search: term, filters: { status: 'ACTIVE' } },
      new HttpContext().set(SKIP_LOADER, true),
    ).pipe(map((p) => p.items));
  }
}

@Injectable({ providedIn: 'root' })
export class SupplierApi extends PartyApi<Supplier> {
  protected readonly resource = 'suppliers';
}

@Injectable({ providedIn: 'root' })
export class CustomerApi extends PartyApi<Customer> {
  protected readonly resource = 'customers';
}

export type AnyPartyApi = PartyApi<AnyParty>;

export const partyLabel = (kind: PartyKind, plural = false): string =>
  kind === 'supplier' ? (plural ? 'Suppliers' : 'Supplier') : plural ? 'Customers' : 'Customer';
