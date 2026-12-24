import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../core/http/base-api.service';
import { nextDocNumber } from '../../../shared/utils/doc-number.util';
import { SalesOrder } from './so.models';

@Injectable({ providedIn: 'root' })
export class SalesOrderApi extends BaseApiService<SalesOrder> {
  protected readonly resource = 'salesOrders';

  nextNumber(year = new Date().getFullYear()): Observable<string> {
    return this.getAll({ soNumber_like: `^SO-${year}-` }).pipe(map((list) => nextDocNumber('SO', list.map((s) => s.soNumber), year)));
  }
}
