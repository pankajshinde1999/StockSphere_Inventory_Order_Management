import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { HasUnsavedChanges } from '../../../../core/guards/unsaved-changes.guard';
import { ROLES, RecordStatus, Role } from '../../../../core/models';
import { NotificationService } from '../../../../core/services/notification.service';
import { FieldError } from '../../../../shared/components/field-error/field-error';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { EnumLabelPipe } from '../../../../shared/pipes/enum-label.pipe';
import { applyServerErrors } from '../../../../shared/utils/form-errors.util';
import { AppValidators } from '../../../../shared/validators/app-validators';
import { uniqueValidator } from '../../../../shared/validators/unique.validator';
import { WarehouseApi } from '../../../inventory/data/inventory.api';
import { Warehouse } from '../../../inventory/data/inventory.models';
import { UserApi } from '../../data/user.api';
import { AppUser } from '../../data/user.models';

/** At least 8 chars with upper, lower, digit and symbol. */
const STRONG_PASSWORD = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,64}$/;

@Component({
  selector: 'app-user-form',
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
    FieldError,
    PageHeader,
    EnumLabelPipe,
  ],
  templateUrl: './user-form.html',
  styleUrl: './user-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserForm implements HasUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(UserApi);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);
  protected readonly currentUserId = inject(AuthService).user()?.id;

  readonly id = input<string>();
  protected readonly userId = computed(() => (this.id() ? Number(this.id()) : undefined));
  protected readonly isEdit = computed(() => this.userId() !== undefined);
  protected readonly isSelf = computed(() => this.userId() !== undefined && this.userId() === this.currentUserId);

  protected readonly roles = ROLES;
  protected readonly warehouses = toSignal(inject(WarehouseApi).options().pipe(catchError(() => of<Warehouse[]>([]))), { initialValue: [] as Warehouse[] });
  protected readonly hidePassword = signal(true);

  protected readonly form = this.fb.group({
    name: this.fb.control('', [Validators.required, AppValidators.notBlank, Validators.minLength(3), Validators.maxLength(80)]),
    email: this.fb.control('', {
      validators: [Validators.required, Validators.email],
      asyncValidators: [uniqueValidator((email) => this.api.emailExists(email, this.userId()), 'emailTaken')],
    }),
    phone: this.fb.control('', [Validators.required, AppValidators.mobile]),
    role: this.fb.control<Role>('STAFF', Validators.required),
    status: this.fb.control<RecordStatus>('ACTIVE'),
    defaultWarehouseId: this.fb.control<number | null>(null),
    password: this.fb.control('', [Validators.required, Validators.pattern(STRONG_PASSWORD)]),
  });

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly loadError = signal<string | null>(null);
  private readonly saved = signal(false);
  private original: AppUser | null = null;

  constructor() {
    effect(() => {
      const id = this.userId();
      if (id !== undefined) untracked(() => this.load(id));
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.saved();
  }

  private load(id: number): void {
    // password becomes optional ("leave blank to keep")
    this.form.controls.password.setValidators([Validators.pattern(STRONG_PASSWORD)]);
    this.loading.set(true);
    this.api
      .getById(id)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (u) => {
          this.original = u;
          this.form.reset({
            name: u.name,
            email: u.email,
            phone: u.phone ?? '',
            role: u.role,
            status: u.status,
            defaultWarehouseId: u.defaultWarehouseId ?? null,
            password: '',
          });
          if (this.isSelf()) {
            // you cannot demote or deactivate yourself
            this.form.controls.role.disable();
            this.form.controls.status.disable();
          }
        },
        error: () => this.loadError.set('User could not be loaded.'),
      });
  }

  save(): void {
    if (this.saving()) return;
    if (this.form.invalid || this.form.pending) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const body: Partial<AppUser> = {
      name: v.name.trim(),
      email: v.email.trim().toLowerCase(),
      phone: v.phone.trim(),
      role: v.role,
      status: v.status,
      defaultWarehouseId: v.defaultWarehouseId,
      ...(v.password ? { password: v.password } : {}),
    };
    const id = this.userId();
    // PATCH on edit so a blank password never overwrites the stored one
    const req$ = id !== undefined ? this.api.patch(id, body) : this.api.create(body as Omit<AppUser, 'id'>);
    this.saving.set(true);
    req$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (u) => {
        this.saved.set(true);
        this.notify.success(`User ${u.name} ${id !== undefined ? 'updated' : 'created'}`);
        void this.router.navigate(['/users']);
      },
      error: (err: unknown) => applyServerErrors(this.form, err),
    });
  }
}
