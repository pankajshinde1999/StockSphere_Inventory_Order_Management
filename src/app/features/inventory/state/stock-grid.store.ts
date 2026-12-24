import { Injectable, inject } from '@angular/core';
import { map, of, switchMap } from 'rxjs';
import { ListStore } from '../../../core/state/list-store';
import { SettingsService } from '../../../core/services/settings.service';
import { ProductApi } from '../../products/data/product.api';
import { Product } from '../../products/data/product.models';
import { StockApi } from '../data/inventory.api';
import { StockRow, availableOf } from '../data/inventory.models';

/** One row of the product × warehouse grid. `id` is the product id. */
export interface StockGridRow {
  id: number;
  product: Product;
  byWarehouse: Record<number, StockRow | undefined>;
  stock: StockRow[];
  onHand: number;
  reserved: number;
  available: number;
  low: boolean;
}

export function toGridRow(product: Product, stock: StockRow[]): StockGridRow {
  const rows = stock.filter((s) => s.productId === product.id);
  const byWarehouse: Record<number, StockRow | undefined> = {};
  rows.forEach((r) => (byWarehouse[r.warehouseId] = r));
  const onHand = rows.reduce((t, r) => t + r.onHand, 0);
  const reserved = rows.reduce((t, r) => t + r.reserved, 0);
  const available = rows.reduce((t, r) => t + availableOf(r), 0);
  return { id: product.id, product, byWarehouse, stock: rows, onHand, reserved, available, low: product.status === 'ACTIVE' && available < product.reorderLevel };
}

/** Pages products (server-side search/sort/filter) then loads stock rows only for that page. */
@Injectable()
export class StockGridStore extends ListStore<StockGridRow> {
  constructor() {
    const productApi = inject(ProductApi);
    const stockApi = inject(StockApi);
    super(
      (q) =>
        productApi.list(q).pipe(
          switchMap((page) =>
            page.items.length
              ? stockApi.forProducts(page.items.map((p) => p.id)).pipe(map((stock) => ({ ...page, items: page.items.map((p) => toGridRow(p, stock)) })))
              : of({ ...page, items: [] as StockGridRow[] }),
          ),
        ),
      { page: 1, pageSize: inject(SettingsService).pageSize(), sort: 'name', order: 'asc', search: '', filters: { status_ne: 'DISCONTINUED' } },
    );
  }
}
