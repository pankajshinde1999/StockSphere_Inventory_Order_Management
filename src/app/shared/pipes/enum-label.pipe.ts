import { Pipe, PipeTransform } from '@angular/core';

const OVERRIDES: Record<string, string> = {
  CGST_SGST: 'CGST + SGST',
  IGST: 'IGST',
  PO: 'Purchase order',
  SO: 'Sales order',
  GRN: 'Goods receipt',
};

export function enumLabel(value: string | null | undefined): string {
  if (!value) return '';
  if (OVERRIDES[value]) return OVERRIDES[value];
  return value
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** PARTIALLY_RECEIVED -> "Partially Received" */
@Pipe({ name: 'enumLabel' })
export class EnumLabelPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return enumLabel(value);
  }
}
