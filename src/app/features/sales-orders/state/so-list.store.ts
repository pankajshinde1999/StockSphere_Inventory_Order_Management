import { Injectable, inject } from '@angular/core';
import { ListStore } from '../../../core/state/list-store';
import { SettingsService } from '../../../core/services/settings.service';
import { SalesOrderApi } from '../data/so.api';
import { SalesOrder } from '../data/so.models';

@Injectable()
export class SoListStore extends ListStore<SalesOrder> {
  constructor() {
    const api = inject(SalesOrderApi);
    super((q) => api.list(q), {
      page: 1,
      pageSize: inject(SettingsService).pageSize(),
      sort: 'id',
      order: 'desc',
      search: '',
      filters: {},
      expand: ['customer', 'warehouse'],
    });
  }
}
