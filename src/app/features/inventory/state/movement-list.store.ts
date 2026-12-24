import { Injectable, inject } from '@angular/core';
import { ListStore } from '../../../core/state/list-store';
import { SettingsService } from '../../../core/services/settings.service';
import { StockMovementApi } from '../data/inventory.api';
import { StockMovement } from '../data/inventory.models';

@Injectable()
export class MovementListStore extends ListStore<StockMovement> {
  constructor() {
    const api = inject(StockMovementApi);
    super((q) => api.list(q), {
      page: 1,
      pageSize: inject(SettingsService).pageSize(),
      sort: 'createdAt',
      order: 'desc',
      filters: {},
      expand: ['product', 'warehouse'],
    });
  }
}
