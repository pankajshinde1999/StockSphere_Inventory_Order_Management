import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { TokenStorageService } from '../auth/token-storage.service';
import { API_CONFIG } from '../config/api.config';

/** FR-30: adds `Authorization: Bearer <token>` to API requests (never to login or third-party URLs). */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(TokenStorageService).getToken();
  const isApi = req.url.startsWith(inject(API_CONFIG).baseUrl);
  if (!token || !isApi || req.url.endsWith('/auth/login')) return next(req);
  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
};
