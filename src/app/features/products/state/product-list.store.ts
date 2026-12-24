import { Injectable, inject } from '@angular/core';
import { ListStore } from '../../../core/state/list-store';
import { SettingsService } from '../../../core/services/settings.service';
import { ProductApi } from '../data/product.api';
import { Product } from '../data/product.models';

/** Provided at the page level, so each page instance gets fresh state. */
@Injectable()
export class ProductListStore extends ListStore<Product> {
  constructor() {
    const api = inject(ProductApi);
    super((q) => api.list(q), {
      page: 1,
      pageSize: inject(SettingsService).pageSize(),
      sort: 'name',
      order: 'asc',
      search: '',
      filters: {},
      expand: ['category'],
    });
  }
}
