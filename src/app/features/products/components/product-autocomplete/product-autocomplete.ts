import { ChangeDetectionStrategy, Component, forwardRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, FormControl, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { catchError, debounceTime, distinctUntilChanged, filter, of, switchMap, tap } from 'rxjs';
import { InrPipe } from '../../../../shared/pipes/inr.pipe';
import { ProductApi } from '../../data/product.api';
import { Product } from '../../data/product.models';

let nextId = 0;

/**
 * Product picker usable as a form control (`formControlName="productId"`): value is the product id.
 * Emits `productSelected` with the full product so forms can prefill price / GST.
 */
@Component({
  selector: 'app-product-autocomplete',
  imports: [ReactiveFormsModule, MatAutocompleteModule, MatFormFieldModule, MatInputModule, MatProgressSpinnerModule, InrPipe],
  templateUrl: './product-autocomplete.html',
  styleUrl: './product-autocomplete.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ProductAutocomplete), multi: true }],
})
export class ProductAutocomplete implements ControlValueAccessor {
  private readonly api = inject(ProductApi);

  readonly label = input('Product');
  readonly priceField = input<'costPrice' | 'sellingPrice'>('sellingPrice');
  readonly invalid = input(false);
  readonly errorText = input<string | null>(null);
  readonly productSelected = output<Product>();

  protected readonly inputId = `product-ac-${nextId++}`;
  protected readonly text = new FormControl<string | Product>('', { nonNullable: true });
  protected readonly options = signal<Product[]>([]);
  protected readonly searching = signal(false);
  /** Mirrors the outer control's validity onto the inner input. */
  protected readonly matcher: ErrorStateMatcher = { isErrorState: () => this.invalid() };

  private onChange: (v: number | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;
  private currentId: number | null = null;

  protected readonly display = (p: Product | string | null): string => (p && typeof p === 'object' ? `${p.sku} · ${p.name}` : (p ?? ''));

  constructor() {
    this.text.valueChanges
      .pipe(
        filter((v): v is string => typeof v === 'string'),
        tap((v) => {
          // typing invalidates the previous selection
          if (this.currentId !== null && v !== '') {
            this.currentId = null;
            this.onChange(null);
          }
        }),
        debounceTime(300),
        distinctUntilChanged(),
        tap(() => this.searching.set(true)),
        switchMap((term) => this.api.search(term).pipe(catchError(() => of<Product[]>([])))),
        takeUntilDestroyed(),
      )
      .subscribe((list) => {
        this.searching.set(false);
        this.options.set(list);
      });
  }

  protected onFocus(): void {
    if (!this.options().length && typeof this.text.value === 'string') {
      this.searching.set(true);
      this.api.search(this.text.value).subscribe({
        next: (list) => this.options.set(list),
        complete: () => this.searching.set(false),
        error: () => this.searching.set(false),
      });
    }
  }

  protected select(e: MatAutocompleteSelectedEvent): void {
    const p = e.option.value as Product;
    this.currentId = p.id;
    this.onChange(p.id);
    this.onTouched();
    this.productSelected.emit(p);
  }

  protected blur(): void {
    this.onTouched();
  }

  writeValue(id: number | null): void {
    this.currentId = id;
    if (id === null || id === undefined) {
      this.text.setValue('', { emitEvent: false });
      return;
    }
    const known = this.options().find((p) => p.id === id);
    if (known) {
      this.text.setValue(known, { emitEvent: false });
      return;
    }
    this.api.getById(id).subscribe({ next: (p) => this.text.setValue(p, { emitEvent: false }), error: () => undefined });
  }

  registerOnChange(fn: (v: number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    if (disabled) this.text.disable({ emitEvent: false });
    else this.text.enable({ emitEvent: false });
  }
}
