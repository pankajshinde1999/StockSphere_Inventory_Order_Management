import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../core/http/base-api.service';
import { SKIP_LOADER } from '../../../core/interceptors/http-context.tokens';
import { AppUser } from './user.models';

@Injectable({ providedIn: 'root' })
export class UserApi extends BaseApiService<AppUser> {
  protected readonly resource = 'users';

  emailExists(email: string, excludeId?: number): Observable<boolean> {
    return this.http
      .get<{ exists: boolean }>(`${this.config.baseUrl}/validation/email-exists`, {
        params: { email, excludeId: excludeId ?? 0 },
        context: new HttpContext().set(SKIP_LOADER, true),
      })
      .pipe(map((r) => r.exists));
  }
}
