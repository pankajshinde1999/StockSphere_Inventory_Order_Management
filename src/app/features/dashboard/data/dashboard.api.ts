import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_CONFIG } from '../../../core/config/api.config';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/http-context.tokens';

export interface MonthlySales {
  month: string; // YYYY-MM
  value: number;
}

export interface DashboardKpis {
  totalProducts: number;
  stockValue: number;
  lowStockCount: number;
  openPurchaseOrders: number;
  pendingSalesOrders: number;
  monthlySales: MonthlySales[];
}

export interface LowStockRow {
  productId: number;
  sku: string;
  name: string;
  unit: string;
  reorderLevel: number;
  available: number;
  shortage: number;
}

/** Dashboard widgets show their own error state, so the global toast is skipped. */
@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly ctx = () => new HttpContext().set(SKIP_ERROR_TOAST, true);

  kpis(): Observable<DashboardKpis> {
    return this.http.get<DashboardKpis>(`${this.config.baseUrl}/dashboard`, { context: this.ctx() });
  }

  lowStock(limit = 10): Observable<LowStockRow[]> {
    return this.http.get<LowStockRow[]>(`${this.config.baseUrl}/reports/low-stock`, { params: { limit }, context: this.ctx() });
  }
}
