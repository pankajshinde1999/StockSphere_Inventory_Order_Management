import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const SKU_RE = /^SKU-\d{5}$/;
export const PINCODE_RE = /^[1-9][0-9]{5}$/;
export const MOBILE_RE = /^[6-9]\d{9}$/;
export const HSN_RE = /^\d{4}(\d{2})?(\d{2})?$/; // 4, 6 or 8 digits
export const HTTPS_URL_RE = /^https:\/\/[^\s/$.?#].[^\s]*$/i;

const isEmpty = (v: unknown) => v === null || v === undefined || v === '';

const pattern =
  (re: RegExp, key: string, upper = true): ValidatorFn =>
  (c) =>
    isEmpty(c.value) || re.test(upper ? String(c.value).toUpperCase() : String(c.value)) ? null : { [key]: true };

const num = (v: unknown): number | null => (isEmpty(v) || Number.isNaN(Number(v)) ? null : Number(v));

export class AppValidators {
  static gstin = pattern(GSTIN_RE, 'gstin');
  static pan = pattern(PAN_RE, 'pan');
  static sku = pattern(SKU_RE, 'sku');
  static pincode = pattern(PINCODE_RE, 'pincode', false);
  static mobile = pattern(MOBILE_RE, 'mobile', false);
  static hsn = pattern(HSN_RE, 'hsn', false);
  static httpsUrl = pattern(HTTPS_URL_RE, 'httpsUrl', false);

  /** Rejects values that are only whitespace (use with `required`). */
  static notBlank: ValidatorFn = (c) => (typeof c.value === 'string' && c.value.length > 0 && !c.value.trim() ? { blank: true } : null);

  static integer: ValidatorFn = (c) => (isEmpty(c.value) || Number.isInteger(Number(c.value)) ? null : { integer: true });

  static nonZero: ValidatorFn = (c) => (isEmpty(c.value) || Number(c.value) !== 0 ? null : { nonZero: true });

  static positive: ValidatorFn = (c) => (isEmpty(c.value) || Number(c.value) > 0 ? null : { positive: true });

  static maxDecimals(places: number): ValidatorFn {
    return (c) => {
      if (isEmpty(c.value)) return null;
      const [, dec = ''] = String(c.value).split('.');
      return dec.length <= places ? null : { maxDecimals: { places } };
    };
  }

  static oneOf<T>(values: readonly T[]): ValidatorFn {
    return (c) => (isEmpty(c.value) || values.includes(c.value as T) ? null : { oneOf: { values } });
  }

  /** Cross-field: GSTIN first 2 digits must match the address state code. */
  static gstinMatchesState(gstinPath = 'gstin', stateCodePath = 'address.stateCode'): ValidatorFn {
    return (group: AbstractControl): ValidationErrors | null => {
      const gstin = String(group.get(gstinPath)?.value ?? '');
      const state = String(group.get(stateCodePath)?.value ?? '');
      return gstin.length >= 2 && state && gstin.slice(0, 2) !== state ? { gstinStateMismatch: true } : null;
    };
  }

  /** Cross-field: PAN must equal GSTIN characters 3–12 when both are present. */
  static panMatchesGstin(gstinPath = 'gstin', panPath = 'pan'): ValidatorFn {
    return (group: AbstractControl): ValidationErrors | null => {
      const gstin = String(group.get(gstinPath)?.value ?? '').toUpperCase();
      const pan = String(group.get(panPath)?.value ?? '').toUpperCase();
      return gstin.length === 15 && pan.length === 10 && gstin.slice(2, 12) !== pan ? { panMismatch: true } : null;
    };
  }

  /** Cross-field: cost <= selling <= mrp */
  static priceOrder(): ValidatorFn {
    return (g: AbstractControl): ValidationErrors | null => {
      const cost = num(g.get('costPrice')?.value);
      const sell = num(g.get('sellingPrice')?.value);
      const mrp = num(g.get('mrp')?.value);
      const errors: ValidationErrors = {};
      if (cost !== null && sell !== null && sell < cost) errors['sellBelowCost'] = true;
      if (sell !== null && mrp !== null && sell > mrp) errors['sellAboveMrp'] = true;
      return Object.keys(errors).length ? errors : null;
    };
  }

  /** FormArray: at least N rows and no duplicate productId */
  static orderLines(min = 1): ValidatorFn {
    return (arr: AbstractControl): ValidationErrors | null => {
      const rows = (arr.value as { productId: number | null }[] | null) ?? [];
      if (rows.length < min) return { minLines: { required: min } };
      const ids = rows.map((r) => r.productId).filter((id): id is number => id !== null && id !== undefined);
      return new Set(ids).size !== ids.length ? { duplicateProduct: true } : null;
    };
  }

  static futureOrToday: ValidatorFn = (c) => {
    if (isEmpty(c.value)) return null;
    const d = new Date(c.value as string | Date);
    if (Number.isNaN(d.getTime())) return { date: true };
    d.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return d < today ? { pastDate: true } : null;
  };

  /** Conditional: `target` is required when `source` equals `whenValue`. Put on the parent group. */
  static requiredWhen(source: string, whenValue: unknown, target: string): ValidatorFn {
    return (g: AbstractControl): ValidationErrors | null => {
      const src = g.get(source)?.value;
      const tgt = g.get(target)?.value;
      return src === whenValue && (isEmpty(tgt) || (typeof tgt === 'string' && !tgt.trim())) ? { [`${target}Required`]: true } : null;
    };
  }

  /** Two controls in a group must differ (e.g. transfer from/to warehouse). */
  static different(a: string, b: string, key = 'same'): ValidatorFn {
    return (g: AbstractControl): ValidationErrors | null => {
      const va = g.get(a)?.value;
      return !isEmpty(va) && va === g.get(b)?.value ? { [key]: true } : null;
    };
  }
}
