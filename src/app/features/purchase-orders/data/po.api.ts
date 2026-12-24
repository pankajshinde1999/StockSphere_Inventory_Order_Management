import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../core/http/base-api.service';
import { nextDocNumber } from '../../../shared/utils/doc-number.util';
import { PurchaseOrder } from './po.models';

@Injectable({ providedIn: 'root' })
export class PurchaseOrderApi extends BaseApiService<PurchaseOrder> {
  protected readonly resource = 'purchaseOrders';

  /** BR-03: next PO number from the highest existing number of the current year. */
  nextNumber(year = new Date().getFullYear()): Observable<string> {
    return this.getAll({ poNumber_like: `^PO-${year}-` }).pipe(map((list) => nextDocNumber('PO', list.map((p) => p.poNumber), year)));
  }
}
