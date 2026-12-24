import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, CanMatchFn, Route, Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { Role } from '../models';

function check(route: Route | ActivatedRouteSnapshot) {
  const roles = (route.data?.['roles'] ?? []) as Role[];
  return inject(AuthService).hasAnyRole(roles) ? true : inject(Router).createUrlTree(['/forbidden']);
}

/** Works for canActivate AND canMatch. Expects `data: { roles: Role[] }` on the route. */
export const roleGuard: CanActivateFn & CanMatchFn = (route: Route | ActivatedRouteSnapshot) => check(route);
