export interface LineInput {
  qty: number;
  rate: number;
  gst: number;
  discountPct: number;
}

export interface Totals {
  subtotal: number;
  discount: number;
  cgst: number;
  sgst: number;
  igst: number;
  taxAmount: number;
  grandTotal: number;
}

export type TaxType = 'CGST_SGST' | 'IGST';

/** BR-15: all money is rounded to 2 decimals. */
export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/** Taxable value of one line after discount. */
export function lineTaxable(l: LineInput): number {
  return round2(l.qty * l.rate * (1 - l.discountPct / 100));
}

/**
 * BR-07: same state -> CGST + SGST (half each), different state -> IGST.
 * Pure function, so it is trivially unit-testable and reusable by PO and SO forms.
 */
export function calculateTotals(lines: LineInput[], intraState: boolean): Totals {
  let gross = 0;
  let subtotal = 0;
  let tax = 0;
  for (const l of lines) {
    const qty = Number(l.qty) || 0;
    const rate = Number(l.rate) || 0;
    const gst = Number(l.gst) || 0;
    const disc = Number(l.discountPct) || 0;
    const taxable = qty * rate * (1 - disc / 100);
    gross += qty * rate;
    subtotal += taxable;
    tax += (taxable * gst) / 100;
  }
  subtotal = round2(subtotal);
  tax = round2(tax);
  const half = round2(tax / 2);
  return {
    subtotal,
    discount: round2(gross - subtotal),
    cgst: intraState ? half : 0,
    sgst: intraState ? round2(tax - half) : 0,
    igst: intraState ? 0 : tax,
    taxAmount: tax,
    grandTotal: round2(subtotal + tax),
  };
}

export function taxTypeFor(partyStateCode: string | null | undefined, warehouseStateCode: string | null | undefined): TaxType {
  return partyStateCode && warehouseStateCode && partyStateCode === warehouseStateCode ? 'CGST_SGST' : 'IGST';
}
