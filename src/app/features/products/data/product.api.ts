import { Injectable } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../core/http/base-api.service';
import { SKIP_LOADER } from '../../../core/interceptors/http-context.tokens';
import { Product } from './product.models';

@Injectable({ providedIn: 'root' })
export class ProductApi extends BaseApiService<Product> {
  protected readonly resource = 'products';

  skuExists(sku: string, excludeId?: number): Observable<boolean> {
    return this.http
      .get<{ exists: boolean }>(`${this.config.baseUrl}/validation/sku-exists`, {
        params: { sku, excludeId: excludeId ?? 0 },
        context: new HttpContext().set(SKIP_LOADER, true),
      })
      .pipe(map((r) => r.exists));
  }

  /** BR-12 pre-check so the UI can explain why delete is unavailable. */
  deletable(id: number): Observable<{ deletable: boolean; reason: string | null }> {
    return this.http.get<{ deletable: boolean; reason: string | null }>(`${this.config.baseUrl}/validation/product-deletable`, {
      params: { id },
    });
  }

  /** Lightweight search for autocompletes. */
  search(term: string, opts: { activeOnly?: boolean; limit?: number } = {}): Observable<Product[]> {
    return this.list(
      {
        page: 1,
        pageSize: opts.limit ?? 10,
        sort: 'name',
        order: 'asc',
        search: term,
        filters: opts.activeOnly === false ? {} : { status: 'ACTIVE' },
      },
      new HttpContext().set(SKIP_LOADER, true),
    ).pipe(map((p) => p.items));
  }
}
