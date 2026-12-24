import { Injectable } from '@angular/core';
import { LoginResponse, TokenPayload, User } from './auth.models';

const KEY = 'ss.auth';

interface StoredSession {
  accessToken: string;
  expiresAt: number;
  user: User;
}

function isStoredSession(value: unknown): value is StoredSession {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v['accessToken'] === 'string' && typeof v['expiresAt'] === 'number' && typeof v['user'] === 'object';
}

/**
 * Persists the session. "Remember me" -> localStorage (survives browser restart),
 * otherwise sessionStorage (cleared when the tab closes).
 */
@Injectable({ providedIn: 'root' })
export class TokenStorageService {
  save(res: LoginResponse, remember: boolean): void {
    this.clear();
    const session: StoredSession = { accessToken: res.accessToken, expiresAt: res.expiresAt, user: res.user };
    (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(session));
  }

  getToken(): string | null {
    const s = this.read();
    return s && !this.isExpired() ? s.accessToken : null;
  }

  getUser(): User | null {
    const s = this.read();
    return s && !this.isExpired() ? s.user : null;
  }

  getExpiresAt(): number | null {
    return this.read()?.expiresAt ?? null;
  }

  /** True when there is no session or the token's `exp` is in the past. */
  isExpired(now = Date.now()): boolean {
    const s = this.read();
    if (!s) return true;
    const payload = this.decode(s.accessToken);
    const exp = payload?.exp ?? s.expiresAt;
    return exp <= now;
  }

  clear(): void {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
  }

  decode(token: string): TokenPayload | null {
    try {
      const b64 = token.replace(/-/g, '+').replace(/_/g, '/');
      const parsed: unknown = JSON.parse(atob(b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), '=')));
      if (parsed && typeof parsed === 'object' && 'exp' in parsed && 'sub' in parsed) return parsed as TokenPayload;
      return null;
    } catch {
      return null;
    }
  }

  private read(): StoredSession | null {
    const raw = localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY);
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return isStoredSession(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
}
