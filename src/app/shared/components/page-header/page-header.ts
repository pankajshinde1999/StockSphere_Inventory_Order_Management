import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Title + subtitle + projected actions (primary action goes in the default slot). */
@Component({
  selector: 'app-page-header',
  templateUrl: './page-header.html',
  styleUrl: './page-header.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
}
