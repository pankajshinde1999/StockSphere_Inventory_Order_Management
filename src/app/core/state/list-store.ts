import { DestroyRef, Signal, WritableSignal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, map, of, switchMap, tap } from 'rxjs';
import { FilterValue, Identifiable, ListQuery, Page, SortDirection } from '../models';

export type ListLoader<T> = (query: ListQuery) => Observable<Page<T>>;

interface ListState<T> {
  loading: boolean;
  error: string | null;
  page: Page<T> | null;
}

/**
 * Signal-based list store (FR-11). Signals hold the state; RxJS `switchMap` cancels stale requests
 * so out-of-order responses can never overwrite newer results.
 * Provide subclasses at the page level so every page instance gets fresh state.
 */
export abstract class ListStore<T extends Identifiable> {
  readonly query: WritableSignal<ListQuery>;
  private readonly reload = signal(0);
  private readonly state = signal<ListState<T>>({ loading: true, error: null, page: null });

  readonly loading = computed(() => this.state().loading);
  readonly error = computed(() => this.state().error);
  readonly items: Signal<T[]> = computed(() => this.state().page?.items ?? []);
  readonly total = computed(() => this.state().page?.total ?? 0);

  protected constructor(loader: ListLoader<T>, initial: ListQuery) {
    this.query = signal(initial);
    const destroyRef = inject(DestroyRef);
    toObservable(computed(() => ({ q: this.query(), r: this.reload() })))
      .pipe(
        tap(() => this.state.update((s) => ({ ...s, loading: true, error: null }))),
        switchMap(({ q }) =>
          loader(q).pipe(
            map((page): ListState<T> => ({ loading: false, error: null, page })),
            catchError((err: unknown) =>
              of<ListState<T>>({
                loading: false,
                error: err instanceof HttpErrorResponse && err.status === 0 ? 'Cannot reach the server' : 'Could not load data',
                page: null,
              }),
            ),
          ),
        ),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe((s) => this.state.set(s));
  }

  setSearch(search: string): void {
    this.query.update((q) => ({ ...q, search, page: 1 }));
  }

  setPage(page: number, pageSize: number): void {
    this.query.update((q) => ({ ...q, page: q.pageSize !== pageSize ? 1 : page, pageSize }));
  }

  setSort(sort: string, order: SortDirection): void {
    this.query.update((q) => ({ ...q, sort: order ? sort : undefined, order, page: 1 }));
  }

  setFilters(filters: Record<string, FilterValue>): void {
    this.query.update((q) => ({ ...q, filters, page: 1 }));
  }

  patchFilters(patch: Record<string, FilterValue>): void {
    this.query.update((q) => ({ ...q, filters: { ...q.filters, ...patch }, page: 1 }));
  }

  refresh(): void {
    this.reload.update((n) => n + 1);
  }
}
