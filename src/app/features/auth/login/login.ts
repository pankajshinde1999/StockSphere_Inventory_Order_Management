import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { errorMessageFor } from '../../../core/interceptors/error.interceptor';
import { FieldError } from '../../../shared/components/field-error/field-error';
import { AutofocusDirective } from '../../../shared/directives/autofocus.directive';

interface DemoAccount {
  role: string;
  email: string;
  password: string;
}

@Component({
  selector: 'app-login',
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatCheckboxModule,
    MatIconModule,
    MatProgressSpinnerModule,
    FieldError,
    AutofocusDirective,
  ],
  templateUrl: './login.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** bound from query params via withComponentInputBinding */
  readonly returnUrl = input<string>();
  readonly expired = input<string>();

  protected readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    remember: [false],
  });

  protected readonly submitting = signal(false);
  protected readonly hidePassword = signal(true);
  protected readonly serverError = signal<string | null>(null);
  protected readonly sessionExpired = computed(() => this.expired() === '1');

  /** Mock-only convenience: the demo accounts from the spec. */
  protected readonly demoAccounts: DemoAccount[] = [
    { role: 'Admin', email: 'admin@stocksphere.in', password: 'Admin@123' },
    { role: 'Manager', email: 'manager@stocksphere.in', password: 'Manager@123' },
    { role: 'Staff', email: 'staff@stocksphere.in', password: 'Staff@123' },
    { role: 'Viewer', email: 'viewer@stocksphere.in', password: 'Viewer@123' },
  ];

  fillDemo(a: DemoAccount): void {
    this.form.patchValue({ email: a.email, password: a.password });
    this.serverError.set(null);
  }

  submit(): void {
    if (this.submitting()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.serverError.set(null);
    const { email, password, remember } = this.form.getRawValue();
    this.auth
      .login(email, password, remember)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => {
          const target = this.safeReturnUrl();
          void this.router.navigateByUrl(target);
        },
        error: (err: unknown) => {
          this.serverError.set(err instanceof HttpErrorResponse ? errorMessageFor(err) : 'Login failed');
        },
      });
  }

  /** Only allow internal paths to avoid open-redirects. */
  private safeReturnUrl(): string {
    const url = this.returnUrl();
    return url && url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/login') ? url : '/dashboard';
  }
}
