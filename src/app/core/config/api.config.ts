import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface ApiConfig {
  baseUrl: string;
  defaultPageSize: number;
}

/** All HTTP URLs are built from this token (FR-06). Override it in tests or to point at another backend. */
export const API_CONFIG = new InjectionToken<ApiConfig>('API_CONFIG', {
  providedIn: 'root',
  factory: () => ({ baseUrl: environment.apiBaseUrl, defaultPageSize: environment.defaultPageSize }),
});
