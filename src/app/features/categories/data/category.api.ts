import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from '../../../core/http/base-api.service';
import { Category } from './category.models';

@Injectable({ providedIn: 'root' })
export class CategoryApi extends BaseApiService<Category> {
  protected readonly resource = 'categories';

  /** All categories sorted by name (for dropdowns). */
  options(): Observable<Category[]> {
    return this.getAll({ _sort: 'name', _order: 'asc' });
  }
}
