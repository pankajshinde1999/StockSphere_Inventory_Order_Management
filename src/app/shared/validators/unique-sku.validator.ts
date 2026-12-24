import { AsyncValidatorFn } from '@angular/forms';
import { Observable } from 'rxjs';
import { uniqueValidator } from './unique.validator';

export interface SkuChecker {
  skuExists(sku: string, excludeId?: number): Observable<boolean>;
}

export function uniqueSkuValidator(api: SkuChecker, excludeId: () => number | undefined): AsyncValidatorFn {
  return uniqueValidator((sku) => api.skuExists(sku.toUpperCase(), excludeId()), 'skuTaken');
}
