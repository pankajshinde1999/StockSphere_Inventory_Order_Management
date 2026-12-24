import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { InrPipe } from '../../../../shared/pipes/inr.pipe';
import { MonthlySales } from '../../data/dashboard.api';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Plain CSS bar chart (no chart library) for monthly sales value. */
@Component({
  selector: 'app-sales-chart',
  imports: [InrPipe],
  templateUrl: './sales-chart.html',
  styleUrl: './sales-chart.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesChart {
  readonly data = input.required<MonthlySales[]>();

  protected readonly bars = computed(() => {
    const rows = this.data();
    const max = Math.max(1, ...rows.map((r) => r.value));
    return rows.map((r) => {
      const [y, m] = r.month.split('-').map(Number);
      return { key: r.month, label: `${MONTHS[(m ?? 1) - 1]} ${String(y).slice(2)}`, value: r.value, pct: Math.round((r.value / max) * 100) };
    });
  });
  protected readonly total = computed(() => this.data().reduce((t, r) => t + r.value, 0));
}
