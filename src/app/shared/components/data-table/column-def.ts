import { TemplateRef } from '@angular/core';

export interface CellContext<T> {
  $implicit: T;
  column: ColumnDef<T>;
}

export interface ColumnDef<T> {
  key: string;
  header: string;
  sortable?: boolean;
  /** simple text cell */
  cell?: (row: T) => string | number | null | undefined;
  /** custom cell (receives the row as $implicit and the column as `column`) */
  template?: TemplateRef<CellContext<T>>;
  align?: 'start' | 'end' | 'center';
  hideOnMobile?: boolean;
  /** arbitrary data for templates, e.g. a warehouse id for a pivot column */
  data?: unknown;
  /** hide the label in mobile card view (e.g. for action columns) */
  hideLabelOnMobile?: boolean;
}
