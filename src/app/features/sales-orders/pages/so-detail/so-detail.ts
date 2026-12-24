import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Observable, filter, finalize } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { PERMISSIONS } from '../../../../core/models';
import { NotificationService } from '../../../../core/services/notification.service';
import { ConfirmDialog, ConfirmDialogData } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { ReasonDialog, ReasonDialogData } from '../../../../shared/components/reason-dialog/reason-dialog';
import { StatusChip } from '../../../../shared/components/status-chip/status-chip';
import { EnumLabelPipe } from '../../../../shared/pipes/enum-label.pipe';
import { InrPipe } from '../../../../shared/pipes/inr.pipe';
import { lineTaxable } from '../../../../shared/utils/gst.util';
import { CustomerApi } from '../../../parties/data/party.api';
import { SoWorkflowService, canTransitionSo } from '../../data/so-workflow.service';
import { SalesOrderApi } from '../../data/so.api';
import { SalesOrder, SoLine, exceedsCredit } from '../../data/so.models';

const STEPS = ['DRAFT', 'CONFIRMED', 'PACKED', 'DISPATCHED', 'DELIVERED'] as const;

@Component({
  selector: 'app-so-detail',
  imports: [RouterLink, DatePipe, MatButtonModule, MatIconModule, MatProgressBarModule, PageHeader, StatusChip, EmptyState, EnumLabelPipe, InrPipe],
  templateUrl: './so-detail.html',
  styleUrl: './so-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SoDetail {
  private readonly api = inject(SalesOrderApi);
  private readonly customerApi = inject(CustomerApi);
  private readonly workflow = inject(SoWorkflowService);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly auth = inject(AuthService);

  readonly id = input.required<string>();
  protected readonly so = signal<SalesOrder | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly steps = STEPS;

  protected readonly canWrite = computed(() => this.auth.hasAnyRole(PERMISSIONS.soCreate));
  protected readonly creditExceeded = computed(() => {
    const so = this.so();
    return !!so && so.status === 'DRAFT' && exceedsCredit(so.customer, so.grandTotal);
  });
  protected readonly actions = computed(() => {
    const so = this.so();
    if (!so || !this.canWrite()) return null;
    const s = so.status;
    return {
      edit: s === 'DRAFT',
      confirm: canTransitionSo(s, 'CONFIRMED'),
      pack: canTransitionSo(s, 'PACKED'),
      dispatch: canTransitionSo(s, 'DISPATCHED'),
      deliver: canTransitionSo(s, 'DELIVERED'),
      cancel: canTransitionSo(s, 'CANCELLED'),
    };
  });
  protected readonly stepIndex = computed(() => {
    const s = this.so()?.status;
    return s ? STEPS.indexOf(s as (typeof STEPS)[number]) : -1;
  });

  constructor() {
    effect(() => {
      const id = Number(this.id());
      untracked(() => this.load(id));
    });
  }

  load(id = Number(this.id())): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .getById(id, ['customer', 'warehouse'])
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({ next: (so) => this.so.set(so), error: () => this.error.set('Sales order could not be loaded.') });
  }

  protected lineTaxable(l: SoLine): number {
    return lineTaxable({ qty: l.quantity, rate: l.unitPrice, gst: l.gstRate, discountPct: l.discountPct });
  }

  private run(action$: Observable<SalesOrder>, message: string): void {
    this.busy.set(true);
    action$.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: () => {
        this.notify.success(message);
        this.load();
      },
      error: () => this.load(),
    });
  }

  private confirmDialog(data: ConfirmDialogData): Observable<boolean> {
    return this.dialog.open(ConfirmDialog, { data, width: '440px' }).afterClosed().pipe(filter((ok): ok is boolean => ok === true));
  }

  confirm(so: SalesOrder): void {
    // re-read the customer so the credit check uses the latest outstanding balance
    this.busy.set(true);
    this.customerApi
      .getById(so.customerId)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe((customer) => {
        if (!exceedsCredit(customer, so.grandTotal)) {
          this.confirmDialog({ title: 'Confirm sales order?', message: `Confirming ${so.soNumber} reserves the ordered quantities in ${so.warehouse?.code}.`, confirmText: 'Confirm' }).subscribe(() =>
            this.run(this.workflow.confirm(so), `${so.soNumber} confirmed — stock reserved`),
          );
          return;
        }
        if (this.auth.role() !== 'ADMIN') {
          this.notify.error(`Credit limit exceeded for ${customer.name}. Only an ADMIN can confirm with an override.`);
          return;
        }
        const data: ReasonDialogData = {
          title: 'Override credit limit?',
          message: `${customer.name}: outstanding ₹${customer.outstanding.toLocaleString('en-IN')} + this order ₹${so.grandTotal.toLocaleString('en-IN')} exceeds the limit of ₹${customer.creditLimit.toLocaleString('en-IN')}. The override is recorded in the audit log.`,
          label: 'Override reason',
          confirmText: 'Override & confirm',
          minLength: 10,
        };
        this.dialog
          .open(ReasonDialog, { data, width: '480px' })
          .afterClosed()
          .pipe(filter((r): r is string => !!r))
          .subscribe((reason) => this.run(this.workflow.confirm(so, { reason }), `${so.soNumber} confirmed with credit override`));
      });
  }

  pack(so: SalesOrder): void {
    this.run(this.workflow.pack(so), `${so.soNumber} packed`);
  }

  dispatch(so: SalesOrder): void {
    this.confirmDialog({
      title: 'Dispatch order?',
      message: `Dispatching ${so.soNumber} reduces on-hand stock in ${so.warehouse?.code} and adds ${so.grandTotal.toLocaleString('en-IN', { style: 'currency', currency: 'INR' })} to the customer's outstanding balance.`,
      confirmText: 'Dispatch',
    }).subscribe(() => this.run(this.workflow.dispatch(so), `${so.soNumber} dispatched`));
  }

  deliver(so: SalesOrder): void {
    this.run(this.workflow.deliver(so), `${so.soNumber} marked delivered`);
  }

  cancel(so: SalesOrder): void {
    const data: ReasonDialogData = {
      title: `Cancel ${so.soNumber}?`,
      message: so.status === 'DRAFT' ? 'The draft will be cancelled.' : 'Reserved stock will be released back to available.',
      label: 'Cancellation reason',
      confirmText: 'Cancel order',
      minLength: 5,
      destructive: true,
    };
    this.dialog
      .open(ReasonDialog, { data, width: '480px' })
      .afterClosed()
      .pipe(filter((r): r is string => !!r))
      .subscribe((reason) => this.run(this.workflow.cancel(so, reason), `${so.soNumber} cancelled`));
  }

  print(): void {
    window.print();
  }
}
