import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import { AbstractControl, ValidationErrors } from '@angular/forms';

type MessageFn = (label: string, arg: unknown) => string;

const arg = (a: unknown, key: string): unknown => (a && typeof a === 'object' && key in a ? (a as Record<string, unknown>)[key] : undefined);

const MESSAGES: Record<string, MessageFn> = {
  required: (l) => `${l} is required`,
  blank: (l) => `${l} cannot be blank`,
  email: () => 'Enter a valid email address',
  minlength: (l, a) => `${l} must be at least ${String(arg(a, 'requiredLength'))} characters`,
  maxlength: (l, a) => `${l} must be at most ${String(arg(a, 'requiredLength'))} characters`,
  min: (l, a) => `${l} must be at least ${String(arg(a, 'min'))}`,
  max: (l, a) => `${l} must be at most ${String(arg(a, 'max'))}`,
  pattern: (l) => `${l} has an invalid format`,
  integer: (l) => `${l} must be a whole number`,
  positive: (l) => `${l} must be greater than 0`,
  nonZero: (l) => `${l} cannot be zero`,
  maxDecimals: (l, a) => `${l} can have at most ${String(arg(a, 'places'))} decimals`,
  oneOf: (l) => `${l} has an invalid value`,
  gstin: () => 'Invalid GSTIN (e.g. 27AABCS1234F1Z5)',
  pan: () => 'Invalid PAN (e.g. AABCS1234F)',
  sku: () => 'SKU must look like SKU-00001',
  pincode: () => 'Pincode must be 6 digits and not start with 0',
  mobile: () => 'Enter a 10-digit Indian mobile number starting with 6-9',
  hsn: () => 'HSN code must be 4, 6 or 8 digits',
  httpsUrl: () => 'Enter a valid https:// URL',
  skuTaken: () => 'This SKU is already in use',
  emailTaken: () => 'This email is already registered',
  pastDate: () => 'Date must be today or later',
  date: () => 'Enter a valid date',
  matDatepickerParse: () => 'Enter a valid date',
  matDatepickerMin: () => 'Date must be today or later',
  exceedsPending: (_l, a) => `Cannot exceed pending quantity (${String(arg(a, 'max'))})`,
  exceedsAvailable: (_l, a) => `Only ${String(arg(a, 'available'))} available`,
  negativeResult: (_l, a) => `Resulting available stock would be ${String(arg(a, 'result'))}`,
  discountLimit: (_l, a) => `Your maximum discount is ${String(arg(a, 'max'))}%`,
  server: (_l, a) => String(a),
};

export function firstErrorMessage(errors: ValidationErrors | null, label: string): string | null {
  if (!errors) return null;
  const [key] = Object.keys(errors);
  if (!key) return null;
  const fn = MESSAGES[key];
  return fn ? fn(label, errors[key]) : `${label} is invalid`;
}

/**
 * FR-21: renders the first error of a control. Place inside `<mat-error>` (shows on touched/submit)
 * or standalone with `[showAlways]` for FormArray / group-level errors.
 */
@Component({
  selector: 'app-field-error',
  templateUrl: './field-error.html',
  styleUrl: './field-error.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldError {
  readonly control = input.required<AbstractControl>();
  readonly label = input('This field');
  /** Only render these error keys (useful for group-level errors). */
  readonly keys = input<string[] | null>(null);
  readonly showAlways = input(false);

  private readonly version = signal(0);

  constructor() {
    // Control events (value/status/touched) are not signals; bump a counter so OnPush re-renders.
    effect((onCleanup) => {
      const sub = this.control().events.subscribe(() => this.version.update((v) => v + 1));
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected readonly message = computed(() => {
    this.version();
    const c = this.control();
    if (this.showAlways() && !c.touched) return null;
    let errors = c.errors;
    const keys = this.keys();
    if (errors && keys) {
      errors = Object.fromEntries(Object.entries(errors).filter(([k]) => keys.includes(k)));
    }
    return firstErrorMessage(errors && Object.keys(errors).length ? errors : null, this.label());
  });
}
