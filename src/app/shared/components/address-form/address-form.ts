import { ChangeDetectionStrategy, Component, effect, input } from '@angular/core';
import { FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { FieldError } from '../field-error/field-error';
import { AppValidators } from '../../validators/app-validators';
import { INDIAN_STATES, stateName } from '../../utils/indian-states';

export interface AddressForm {
  line1: FormControl<string>;
  city: FormControl<string>;
  state: FormControl<string>;
  stateCode: FormControl<string>;
  pincode: FormControl<string>;
}

/** Builds the typed address group; used by any parent form that embeds <app-address-form>. */
export function buildAddressGroup(fb: NonNullableFormBuilder): FormGroup<AddressForm> {
  return fb.group({
    line1: fb.control('', [Validators.required, AppValidators.notBlank, Validators.maxLength(200)]),
    city: fb.control('', [Validators.required, AppValidators.notBlank, Validators.maxLength(60)]),
    state: fb.control(''),
    stateCode: fb.control('', Validators.required),
    pincode: fb.control('', [Validators.required, AppValidators.pincode]),
  });
}

/** Presentational sub-form: receives the group from the parent, keeps `state` in sync with `stateCode`. */
@Component({
  selector: 'app-address-form',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule, FieldError],
  templateUrl: './address-form.html',
  styleUrl: './address-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddressFormComponent {
  readonly group = input.required<FormGroup<AddressForm>>();
  protected readonly states = INDIAN_STATES;

  constructor() {
    effect((onCleanup) => {
      const g = this.group();
      const sub = g.controls.stateCode.valueChanges.subscribe((code) => g.controls.state.setValue(stateName(code)));
      onCleanup(() => sub.unsubscribe());
    });
  }
}
