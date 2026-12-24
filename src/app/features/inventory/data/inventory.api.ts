import { Injectable } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';
import { BaseApiService } from '../../../core/http/base-api.service';
import { StockMovement, StockRow, Warehouse } from './inventory.models';

@Injectable({ providedIn: 'root' })
export class WarehouseApi extends BaseApiService<Warehouse> {
  protected readonly resource = 'warehouses';
  private cache$: Observable<Warehouse[]> | null = null;

  /** Warehouses rarely change: cached for the session. */
  options(): Observable<Warehouse[]> {
    this.cache$ ??= this.getAll({ _sort: 'code', _order: 'asc' }).pipe(shareReplay({ bufferSize: 1, refCount: false }));
    return this.cache$;
  }
}

@Injectable({ providedIn: 'root' })
export class StockApi extends BaseApiService<StockRow> {
  protected readonly resource = 'stock';

  forProducts(productIds: number[], warehouseId?: number | null): Observable<StockRow[]> {
    return this.getAll({ productId: productIds.length ? productIds : [-1], warehouseId: warehouseId ?? null });
  }

  forProduct(productId: number): Observable<StockRow[]> {
    return this.getAll({ productId, _expand: 'warehouse' });
  }

  find(productId: number, warehouseId: number): Observable<StockRow[]> {
    return this.getAll({ productId, warehouseId });
  }
}

@Injectable({ providedIn: 'root' })
export class StockMovementApi extends BaseApiService<StockMovement> {
  protected readonly resource = 'stockMovements';

  recentForProduct(productId: number, limit = 20): Observable<StockMovement[]> {
    return this.getAll({ productId, _sort: 'createdAt,id', _order: 'desc,desc', _limit: limit, _expand: 'warehouse' });
  }

  recent(limit = 10): Observable<StockMovement[]> {
    return this.getAll({ _sort: 'createdAt,id', _order: 'desc,desc', _limit: limit, _expand: ['product', 'warehouse'] });
  }
}
