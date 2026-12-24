import { ChangeDetectionStrategy, Component, effect, input, output, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { debounceTime, distinctUntilChanged, map } from 'rxjs';

/** FR-10: debounced (400 ms) search input that only emits distinct, trimmed values. */
@Component({
  selector: 'app-search-box',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatIconModule, MatButtonModule],
  templateUrl: './search-box.html',
  styleUrl: './search-box.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchBox {
  readonly value = input('');
  readonly placeholder = input('Search');
  readonly debounce = input(400);
  readonly search = output<string>();

  protected readonly control = new FormControl('', { nonNullable: true });

  constructor() {
    effect(() => {
      const v = this.value();
      untracked(() => {
        if (v !== this.control.value.trim()) this.control.setValue(v, { emitEvent: false });
      });
    });
    this.control.valueChanges
      .pipe(
        map((v) => v.trim()),
        debounceTime(this.debounce()),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((v) => this.search.emit(v));
  }

  clear(): void {
    this.control.setValue('');
  }
}
