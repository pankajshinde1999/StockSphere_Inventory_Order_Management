export type SortDirection = 'asc' | 'desc' | '';

export type FilterValue = string | number | boolean | (string | number)[] | null | undefined;

/** Backend-neutral list query. `BaseApiService.toParams()` maps it to the backend's query syntax. */
export interface ListQuery {
  /** 1-based page number */
  page: number;
  pageSize: number;
  sort?: string;
  order?: SortDirection;
  search?: string;
  filters?: Record<string, FilterValue>;
  expand?: string[];
}

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
