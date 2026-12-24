import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-kpi-card',
  imports: [MatIconModule, RouterLink],
  templateUrl: './kpi-card.html',
  styleUrl: './kpi-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KpiCard {
  readonly label = input.required<string>();
  readonly value = input.required<string | number | null>();
  readonly icon = input('insights');
  readonly hint = input<string | null>(null);
  readonly tone = input<'default' | 'warn'>('default');
  readonly link = input<string | null>(null);
  readonly linkParams = input<Record<string, string>>({});
}
