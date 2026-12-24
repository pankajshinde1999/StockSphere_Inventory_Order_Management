import { Injectable, inject } from '@angular/core';
import { ListStore } from '../../../core/state/list-store';
import { SettingsService } from '../../../core/services/settings.service';
import { PurchaseOrderApi } from '../data/po.api';
import { PurchaseOrder } from '../data/po.models';

@Injectable()
export class PoListStore extends ListStore<PurchaseOrder> {
  constructor() {
    const api = inject(PurchaseOrderApi);
    super((q) => api.list(q), {
      page: 1,
      pageSize: inject(SettingsService).pageSize(),
      sort: 'id',
      order: 'desc',
      search: '',
      filters: {},
      expand: ['supplier', 'warehouse'],
    });
  }
}
