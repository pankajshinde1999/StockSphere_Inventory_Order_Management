import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { enumLabel } from '../../pipes/enum-label.pipe';

const TONES: Record<string, string> = {
  DRAFT: 'neutral',
  INACTIVE: 'neutral',
  SUBMITTED: 'info',
  CONFIRMED: 'info',
  APPROVED: 'teal',
  PACKED: 'teal',
  DISPATCHED: 'teal',
  ACTIVE: 'success',
  RECEIVED: 'success',
  DELIVERED: 'success',
  CLOSED: 'neutral',
  IN: 'success',
  TRANSFER_IN: 'success',
  OUT: 'danger',
  TRANSFER_OUT: 'warn',
  ADJUSTMENT: 'info',
  PARTIALLY_RECEIVED: 'warn',
  LOW: 'warn',
  OK: 'success',
  REJECTED: 'danger',
  CANCELLED: 'danger',
  DISCONTINUED: 'danger',
  ADMIN: 'danger',
  MANAGER: 'teal',
  STAFF: 'info',
  VIEWER: 'neutral',
  POST: 'success',
  PUT: 'info',
  PATCH: 'teal',
  DELETE: 'danger',
};

/** Coloured status pill; always includes the text so colour is never the only indicator. */
@Component({
  selector: 'app-status-chip',
  templateUrl: './status-chip.html',
  styleUrl: './status-chip.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusChip {
  readonly status = input.required<string | null | undefined>();
  readonly label = input<string | null>(null);
  protected readonly tone = computed(() => TONES[this.status() ?? ''] ?? 'neutral');
  protected readonly text = computed(() => this.label() ?? enumLabel(this.status()));
}
