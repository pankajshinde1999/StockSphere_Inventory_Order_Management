import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

export interface Crumb {
  label: string;
  url: string;
}

export function buildCrumbs(root: ActivatedRouteSnapshot): Crumb[] {
  const crumbs: Crumb[] = [];
  let route: ActivatedRouteSnapshot | null = root;
  let url = '';
  while (route) {
    const segment = route.url.map((s) => s.path).join('/');
    if (segment) url += `/${segment}`;
    const cfg = route.routeConfig;
    const explicit = cfg?.data?.['breadcrumb'];
    const label = typeof explicit === 'string' ? explicit : cfg && cfg.path !== '' && typeof cfg.title === 'string' ? cfg.title : null;
    if (label && crumbs.at(-1)?.label !== label) crumbs.push({ label, url: url || '/' });
    route = route.firstChild;
  }
  return crumbs;
}

/** Breadcrumbs built from route `title` data. */
@Component({
  selector: 'app-breadcrumbs',
  imports: [RouterLink],
  templateUrl: './breadcrumbs.html',
  styleUrl: './breadcrumbs.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Breadcrumbs {
  private readonly router = inject(Router);
  protected readonly crumbs = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      startWith(null),
      map(() => buildCrumbs(this.router.routerState.snapshot.root)),
    ),
    { initialValue: [] },
  );
}
