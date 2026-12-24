import { WritableSignal, effect, inject } from '@angular/core';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { FilterValue, ListQuery, PAGE_SIZE_OPTIONS } from '../models';

export interface UrlFilterSpec {
  key: string;
  multi?: boolean;
  type?: 'string' | 'number' | 'boolean';
}

function convert(raw: string, type: UrlFilterSpec['type']): string | number | boolean | null {
  if (type === 'number') {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  if (type === 'boolean') return raw === 'true';
  return raw;
}

/**
 * Mirrors a list query in the URL (FR-11): reads query params once on load, then writes every change
 * back with `replaceUrl`, so refresh keeps state and the URL is shareable. Call from a constructor.
 */
export function syncListQueryWithUrl(query: WritableSignal<ListQuery>, filters: UrlFilterSpec[] = []): void {
  const router = inject(Router);
  const route = inject(ActivatedRoute);
  const qp = route.snapshot.queryParamMap;

  query.update((q) => {
    const next: ListQuery = { ...q, filters: { ...q.filters } };
    if (qp.has('page')) next.page = Math.max(1, Math.floor(Number(qp.get('page'))) || 1);
    if (qp.has('size')) {
      const size = Number(qp.get('size'));
      if (PAGE_SIZE_OPTIONS.some((s) => s === size)) next.pageSize = size;
    }
    if (qp.has('sort')) next.sort = qp.get('sort') ?? undefined;
    if (qp.has('order')) {
      const o = qp.get('order');
      next.order = o === 'asc' || o === 'desc' ? o : '';
    }
    if (qp.has('q')) next.search = qp.get('q') ?? '';
    for (const f of filters) {
      if (!qp.has(f.key)) continue;
      let value: FilterValue;
      if (f.multi) {
        value = qp
          .getAll(f.key)
          .map((v) => convert(v, f.type))
          .filter((v): v is string | number => v !== null && typeof v !== 'boolean');
      } else {
        value = convert(qp.get(f.key) ?? '', f.type);
      }
      next.filters![f.key] = value;
    }
    return next;
  });

  effect(() => {
    const q = query();
    const queryParams: Params = {
      page: q.page > 1 ? q.page : null,
      size: q.pageSize,
      sort: q.sort && q.order ? q.sort : null,
      order: q.sort && q.order ? q.order : null,
      q: q.search?.trim() || null,
    };
    for (const f of filters) {
      const v = q.filters?.[f.key];
      queryParams[f.key] = v === '' || v === null || v === undefined || v === false || (Array.isArray(v) && !v.length) ? null : v;
    }
    void router.navigate([], { relativeTo: route, queryParams, replaceUrl: true });
  });
}
