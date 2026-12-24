import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { catchError, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { HasUnsavedChanges } from '../../core/guards/unsaved-changes.guard';
import { PAGE_SIZE_OPTIONS } from '../../core/models';
import { NotificationService } from '../../core/services/notification.service';
import { SettingsService, ThemeMode } from '../../core/services/settings.service';
import { FieldError } from '../../shared/components/field-error/field-error';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { StatusChip } from '../../shared/components/status-chip/status-chip';
import { WarehouseApi } from '../inventory/data/inventory.api';
import { Warehouse } from '../inventory/data/inventory.models';

/** Profile & preferences, persisted in localStorage via SettingsService (§4.11). */
@Component({
  selector: 'app-settings',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatButtonModule, MatButtonToggleModule, MatIconModule, FieldError, PageHeader, StatusChip],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPage implements HasUnsavedChanges {
  private readonly settings = inject(SettingsService);
  private readonly notify = inject(NotificationService);
  protected readonly user = inject(AuthService).user;
  protected readonly pageSizes = PAGE_SIZE_OPTIONS;
  protected readonly warehouses = toSignal(inject(WarehouseApi).options().pipe(catchError(() => of<Warehouse[]>([]))), { initialValue: [] as Warehouse[] });

  protected readonly form = inject(NonNullableFormBuilder).group({
    displayName: [this.settings.displayName(), [Validators.maxLength(60)]],
    theme: [this.settings.theme() as ThemeMode],
    pageSize: [this.settings.pageSize()],
    defaultWarehouseId: [this.settings.defaultWarehouseId()],
  });

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.settings.update({ ...v, displayName: v.displayName.trim() });
    this.form.markAsPristine();
    this.notify.success('Settings saved');
  }

  reset(): void {
    this.settings.reset();
    this.form.reset({
      displayName: this.settings.displayName(),
      theme: this.settings.theme(),
      pageSize: this.settings.pageSize(),
      defaultWarehouseId: this.settings.defaultWarehouseId(),
    });
    this.notify.info('Settings restored to defaults');
  }
}
