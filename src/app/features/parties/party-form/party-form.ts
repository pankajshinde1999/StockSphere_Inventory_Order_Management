import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { HasUnsavedChanges } from '../../../core/guards/unsaved-changes.guard';
import { PERMISSIONS, RecordStatus } from '../../../core/models';
import { NotificationService } from '../../../core/services/notification.service';
import { AddressFormComponent, buildAddressGroup } from '../../../shared/components/address-form/address-form';
import { FieldError } from '../../../shared/components/field-error/field-error';
import { PageHeader } from '../../../shared/components/page-header/page-header';
import { StatusChip } from '../../../shared/components/status-chip/status-chip';
import { InrPipe } from '../../../shared/pipes/inr.pipe';
import { applyServerErrors } from '../../../shared/utils/form-errors.util';
import { GroupErrorMatcher } from '../../../shared/utils/group-error-matcher';
import { AppValidators } from '../../../shared/validators/app-validators';
import { AnyPartyApi, CustomerApi, SupplierApi, partyLabel } from '../data/party.api';
import { AnyParty, PAYMENT_TERMS, PartyKind } from '../data/party.models';

/** Create / view / edit a supplier or customer. Read-only for roles without write permission. */
@Component({
  selector: 'app-party-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
    AddressFormComponent,
    FieldError,
    PageHeader,
    StatusChip,
    InrPipe,
  ],
  templateUrl: './party-form.html',
  styleUrl: './party-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartyForm implements HasUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);
  protected readonly kind = (inject(ActivatedRoute).snapshot.data['kind'] as PartyKind) ?? 'supplier';
  private readonly api: AnyPartyApi = this.kind === 'supplier' ? inject(SupplierApi) : inject(CustomerApi);
  protected readonly isCustomer = this.kind === 'customer';
  protected readonly label = partyLabel(this.kind);
  protected readonly listUrl = this.kind === 'supplier' ? '/suppliers' : '/customers';
  protected readonly canEdit = inject(AuthService).hasAnyRole(PERMISSIONS.partiesWrite);

  readonly id = input<string>();
  protected readonly partyId = computed(() => (this.id() ? Number(this.id()) : undefined));
  protected readonly isEdit = computed(() => this.partyId() !== undefined);

  protected readonly terms = PAYMENT_TERMS;
  protected readonly gstinMatcher = new GroupErrorMatcher(['gstinStateMismatch']);
  protected readonly panMatcher = new GroupErrorMatcher(['panMismatch']);

  protected readonly form = this.fb.group(
    {
      name: this.fb.control('', [Validators.required, AppValidators.notBlank, Validators.minLength(3), Validators.maxLength(150)]),
      // GSTIN is mandatory for suppliers; optional for (B2C) customers
      gstin: this.fb.control('', this.isCustomer ? [AppValidators.gstin] : [Validators.required, AppValidators.gstin]),
      pan: this.fb.control('', AppValidators.pan),
      contactPerson: this.fb.control('', [Validators.required, AppValidators.notBlank, Validators.maxLength(100)]),
      phone: this.fb.control('', [Validators.required, AppValidators.mobile]),
      email: this.fb.control('', [Validators.required, Validators.email, Validators.maxLength(120)]),
      paymentTermsDays: this.fb.control<number>(30, [Validators.required, AppValidators.oneOf(PAYMENT_TERMS)]),
      creditLimit: this.fb.control<number | null>(this.isCustomer ? 100000 : null, this.isCustomer ? [Validators.required, Validators.min(0), Validators.max(10000000)] : []),
      status: this.fb.control<RecordStatus>('ACTIVE'),
      address: buildAddressGroup(this.fb),
    },
    { validators: [AppValidators.gstinMatchesState(), AppValidators.panMatchesGstin()] },
  );

  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly original = signal<AnyParty | null>(null);
  private readonly saved = signal(false);

  constructor() {
    if (!this.canEdit) this.form.disable();
    effect(() => {
      const id = this.partyId();
      if (id !== undefined) untracked(() => this.load(id));
    });
  }

  hasUnsavedChanges(): boolean {
    return this.canEdit && this.form.dirty && !this.saved();
  }

  private load(id: number): void {
    this.loading.set(true);
    this.api
      .getById(id)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (p) => {
          this.original.set(p);
          this.form.reset({
            name: p.name,
            gstin: p.gstin ?? '',
            pan: p.pan ?? '',
            contactPerson: p.contactPerson,
            phone: p.phone,
            email: p.email,
            paymentTermsDays: p.paymentTermsDays,
            creditLimit: p.creditLimit ?? null,
            status: p.status,
            address: { ...p.address },
          });
        },
        error: () => this.loadError.set(`${this.label} could not be loaded.`),
      });
  }

  protected upper(ctrl: 'gstin' | 'pan'): void {
    const c = this.form.controls[ctrl];
    const v = c.value.toUpperCase().trim();
    if (v !== c.value) c.setValue(v);
  }

  /** Convenience: derive PAN from a valid GSTIN. */
  protected fillPanFromGstin(): void {
    const g = this.form.controls.gstin.value;
    if (g.length === 15 && !this.form.controls.pan.value) {
      this.form.controls.pan.setValue(g.slice(2, 12));
      this.form.controls.pan.markAsDirty();
    }
  }

  save(): void {
    if (this.saving() || !this.canEdit) return;
    this.upper('gstin');
    this.upper('pan');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const existing = this.original();
    const body: Omit<AnyParty, 'id'> = {
      ...(existing ? withoutId(existing) : {}),
      name: v.name.trim(),
      gstin: v.gstin,
      pan: v.pan,
      contactPerson: v.contactPerson.trim(),
      phone: v.phone.trim(),
      email: v.email.trim().toLowerCase(),
      paymentTermsDays: Number(v.paymentTermsDays),
      status: v.status,
      address: { ...v.address, line1: v.address.line1.trim(), city: v.address.city.trim() },
      ...(this.isCustomer ? { creditLimit: Number(v.creditLimit), outstanding: existing?.outstanding ?? 0 } : {}),
    };
    const id = this.partyId();
    this.saving.set(true);
    (id !== undefined ? this.api.update(id, body) : this.api.create(body)).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (p) => {
        this.saved.set(true);
        this.notify.success(`${this.label} ${p.name} ${id !== undefined ? 'updated' : 'created'}`);
        void this.router.navigate([this.listUrl]);
      },
      error: (err: unknown) => applyServerErrors(this.form, err),
    });
  }
}

function withoutId(p: AnyParty): Omit<AnyParty, 'id'> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, ...rest } = p;
  return rest;
}
