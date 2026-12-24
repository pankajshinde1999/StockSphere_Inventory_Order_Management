import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, map, tap } from 'rxjs';
import { API_CONFIG } from '../config/api.config';
import { SKIP_ERROR_TOAST } from '../interceptors/http-context.tokens';
import { Role } from '../models';
import { LoginResponse, User } from './auth.models';
import { TokenStorageService } from './token-storage.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly storage = inject(TokenStorageService);
  private readonly router = inject(Router);

  private readonly _user = signal<User | null>(this.storage.getUser());
  private expiryTimer: ReturnType<typeof setTimeout> | null = null;

  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => !!this._user() && !this.storage.isExpired());
  readonly role = computed<Role | null>(() => this._user()?.role ?? null);

  constructor() {
    // Check `exp` on app start; schedule auto-logout for a still-valid session.
    if (this.storage.isExpired()) {
      this.storage.clear();
      this._user.set(null);
    } else {
      this.scheduleExpiry();
    }
  }

  login(email: string, password: string, remember: boolean): Observable<User> {
    return this.http
      .post<LoginResponse>(
        `${this.config.baseUrl}/auth/login`,
        { email: email.trim().toLowerCase(), password },
        { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
      )
      .pipe(
        tap((res) => this.storage.save(res, remember)),
        map((res) => res.user),
        tap((user) => {
          this._user.set(user);
          this.scheduleExpiry();
        }),
      );
  }

  hasAnyRole(roles: readonly Role[]): boolean {
    const r = this.role();
    return !!r && roles.includes(r);
  }

  logout(opts: { reason?: 'expired' | 'manual'; returnUrl?: string } = {}): void {
    const wasLoggedIn = !!this._user();
    this.storage.clear();
    this._user.set(null);
    if (this.expiryTimer) clearTimeout(this.expiryTimer);
    this.expiryTimer = null;
    const queryParams: Record<string, string | number> = {};
    if (opts.reason === 'expired' && wasLoggedIn) queryParams['expired'] = 1;
    if (opts.returnUrl && !opts.returnUrl.startsWith('/login')) queryParams['returnUrl'] = opts.returnUrl;
    void this.router.navigate(['/login'], { queryParams });
  }

  private scheduleExpiry(): void {
    if (this.expiryTimer) clearTimeout(this.expiryTimer);
    const exp = this.storage.getExpiresAt();
    if (!exp) return;
    // setTimeout overflows above ~24.8 days; tokens here live 1 hour
    const ms = Math.min(exp - Date.now(), 2_000_000_000);
    this.expiryTimer = setTimeout(() => this.logout({ reason: 'expired', returnUrl: this.router.url }), Math.max(ms, 0));
  }
}
