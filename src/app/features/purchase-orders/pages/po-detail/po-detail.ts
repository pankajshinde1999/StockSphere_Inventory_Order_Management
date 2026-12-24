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
import { round2 } from '../../../../shared/utils/gst.util';
import { GrnDialog } from '../../components/grn-dialog/grn-dialog';
import { PoWorkflowService, canTransition } from '../../data/po-workflow.service';
import { PurchaseOrderApi } from '../../data/po.api';
import { PoLine, PurchaseOrder, pendingQty } from '../../data/po.models';

@Component({
  selector: 'app-po-detail',
  imports: [RouterLink, DatePipe, MatButtonModule, MatIconModule, MatProgressBarModule, PageHeader, StatusChip, EmptyState, EnumLabelPipe, InrPipe],
  templateUrl: './po-detail.html',
  styleUrl: './po-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PoDetail {
  private readonly api = inject(PurchaseOrderApi);
  private readonly workflow = inject(PoWorkflowService);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly auth = inject(AuthService);

  readonly id = input.required<string>();
  protected readonly po = signal<PurchaseOrder | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly pending = pendingQty;

  private readonly can = (perm: keyof typeof PERMISSIONS) => this.auth.hasAnyRole(PERMISSIONS[perm]);

  protected readonly actions = computed(() => {
    const po = this.po();
    if (!po) return null;
    const s = po.status;
    return {
      edit: s === 'DRAFT' && this.can('poCreate'),
      submit: s === 'DRAFT' && this.can('poCreate'),
      approve: canTransition(s, 'APPROVED') && this.can('poApprove'),
      reject: canTransition(s, 'REJECTED') && this.can('poApprove'),
      receive: (s === 'APPROVED' || s === 'PARTIALLY_RECEIVED') && this.can('poReceive'),
      close: canTransition(s, 'CLOSED') && this.can('poClose'),
      cancel: canTransition(s, 'CANCELLED') && this.can('poCreate'),
    };
  });

  protected readonly receivedPct = computed(() => {
    const po = this.po();
    if (!po) return 0;
    const ordered = po.items.reduce((t, l) => t + l.quantity, 0);
    const received = po.items.reduce((t, l) => t + (l.receivedQty ?? 0), 0);
    return ordered ? Math.round((received / ordered) * 100) : 0;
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
      .getById(id, ['supplier', 'warehouse'])
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({ next: (po) => this.po.set(po), error: () => this.error.set('Purchase order could not be loaded.') });
  }

  protected lineTaxable(l: PoLine): number {
    return round2(l.quantity * l.unitCost);
  }

  private run(action$: Observable<PurchaseOrder>, message: string): void {
    this.busy.set(true);
    action$.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: (updated) => {
        this.notify.success(message);
        this.po.update((p) => (p ? { ...p, ...updated, supplier: p.supplier, warehouse: p.warehouse } : updated));
      },
      error: () => this.load(),
    });
  }

  private confirm(data: ConfirmDialogData): Observable<boolean> {
    return this.dialog.open(ConfirmDialog, { data, width: '440px' }).afterClosed().pipe(filter((ok): ok is boolean => ok === true));
  }

  submit(po: PurchaseOrder): void {
    this.confirm({ title: 'Submit for approval?', message: `${po.poNumber} will be sent to a manager for approval and can no longer be edited.`, confirmText: 'Submit' })
      .subscribe(() => this.run(this.workflow.submit(po), `${po.poNumber} submitted`));
  }

  approve(po: PurchaseOrder): void {
    this.confirm({ title: 'Approve purchase order?', message: `Approve ${po.poNumber} for ${po.grandTotal.toLocaleString('en-IN', { style: 'currency', currency: 'INR' })}?`, confirmText: 'Approve' }).subscribe(() =>
      this.run(this.workflow.approve(po), `${po.poNumber} approved`),
    );
  }

  reject(po: PurchaseOrder): void {
    const data: ReasonDialogData = { title: `Reject ${po.poNumber}`, message: 'The reason is shown to the requester and stored in the audit log.', confirmText: 'Reject', minLength: 10, destructive: true };
    this.dialog
      .open(ReasonDialog, { data, width: '480px' })
      .afterClosed()
      .pipe(filter((r): r is string => !!r))
      .subscribe((reason) => this.run(this.workflow.reject(po, reason), `${po.poNumber} rejected`));
  }

  cancel(po: PurchaseOrder): void {
    this.confirm({ title: 'Cancel purchase order?', message: `${po.poNumber} will be cancelled. This cannot be undone.`, confirmText: 'Cancel PO', cancelText: 'Keep', destructive: true }).subscribe(() =>
      this.run(this.workflow.cancel(po), `${po.poNumber} cancelled`),
    );
  }

  close(po: PurchaseOrder): void {
    const short = po.items.some((l) => pendingQty(l) > 0);
    this.confirm({
      title: 'Close purchase order?',
      message: short ? `${po.poNumber} still has pending quantities. Closing will short-close the remaining lines.` : `Close ${po.poNumber}?`,
      confirmText: 'Close PO',
    }).subscribe(() => this.run(this.workflow.close(po), `${po.poNumber} closed`));
  }

  receive(po: PurchaseOrder): void {
    this.dialog
      .open(GrnDialog, { data: po, width: '720px', maxWidth: '95vw' })
      .afterClosed()
      .pipe(filter((u): u is PurchaseOrder => !!u))
      .subscribe((u) => this.po.set({ ...u, supplier: po.supplier, warehouse: po.warehouse }));
  }

  print(): void {
    window.print();
  }

}
