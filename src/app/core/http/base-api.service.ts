import { HttpClient, HttpContext, HttpParams, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_CONFIG } from '../config/api.config';
import { FilterValue, Identifiable, ListQuery, Page } from '../models';

export type QueryParams = Record<string, FilterValue>;

/**
 * Generic REST client (FR-07). Feature services extend this and only declare `resource`.
 * To move from JSON Server to Express, change ONLY `toParams()` / `list()` here.
 */
export abstract class BaseApiService<T extends Identifiable> {
  protected readonly http = inject(HttpClient);
  protected readonly config = inject(API_CONFIG);
  protected abstract readonly resource: string;

  protected get url(): string {
    return `${this.config.baseUrl}/${this.resource}`;
  }

  list(query: ListQuery, context?: HttpContext): Observable<Page<T>> {
    return this.http
      .get<T[]>(this.url, { params: this.toParams(query), observe: 'response', context })
      .pipe(
        map((res: HttpResponse<T[]>) => ({
          items: res.body ?? [],
          total: Number(res.headers.get('X-Total-Count') ?? res.body?.length ?? 0),
          page: query.page,
          pageSize: query.pageSize,
        })),
      );
  }

  /** Unpaged fetch for dropdowns and lookups. */
  getAll(params: QueryParams = {}, context?: HttpContext): Observable<T[]> {
    return this.http.get<T[]>(this.url, { params: this.toHttpParams(params), context });
  }

  getById(id: number, expand: string[] = []): Observable<T> {
    let params = new HttpParams();
    expand.forEach((e) => (params = params.append('_expand', e)));
    return this.http.get<T>(`${this.url}/${id}`, { params });
  }

  create(body: Omit<T, 'id'>): Observable<T> {
    return this.http.post<T>(this.url, body);
  }

  update(id: number, body: Omit<T, 'id'>): Observable<T> {
    return this.http.put<T>(`${this.url}/${id}`, body);
  }

  patch(id: number, body: Partial<T>): Observable<T> {
    return this.http.patch<T>(`${this.url}/${id}`, body);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  /** Maps the backend-neutral ListQuery to JSON Server params. */
  protected toParams(q: ListQuery): HttpParams {
    let p = new HttpParams().set('_page', q.page).set('_limit', q.pageSize);
    if (q.sort && q.order) p = p.set('_sort', q.sort).set('_order', q.order);
    if (q.search?.trim()) p = p.set('q', q.search.trim());
    q.expand?.forEach((e) => (p = p.append('_expand', e)));
    return this.appendFilters(p, q.filters ?? {});
  }

  protected toHttpParams(params: QueryParams): HttpParams {
    return this.appendFilters(new HttpParams(), params);
  }

  private appendFilters(p: HttpParams, filters: QueryParams): HttpParams {
    Object.entries(filters).forEach(([key, value]) => {
      if (value === null || value === undefined || value === '') return;
      (Array.isArray(value) ? value : [value]).forEach((v) => (p = p.append(key, String(v))));
    });
    return p;
  }
}
