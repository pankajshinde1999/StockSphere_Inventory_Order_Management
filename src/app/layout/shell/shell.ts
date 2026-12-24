import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterOutlet } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { map } from 'rxjs';
import { LoadingService } from '../../core/services/loading.service';
import { Sidenav } from '../sidenav/sidenav';
import { Toolbar } from '../toolbar/toolbar';
import { Breadcrumbs } from '../breadcrumbs/breadcrumbs';
import { DATE_PROVIDERS } from '../../core/config/date.providers';

/** App shell: side-mode sidenav on >= 1024 px, overlay below; global progress bar. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, MatSidenavModule, MatProgressBarModule, Sidenav, Toolbar, Breadcrumbs],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [DATE_PROVIDERS],
})
export class Shell {
  protected readonly loading = inject(LoadingService).isLoading;
  protected readonly isDesktop = toSignal(
    inject(BreakpointObserver)
      .observe('(min-width: 1024px)')
      .pipe(map((r) => r.matches)),
    { initialValue: true },
  );
  protected readonly mobileOpen = signal(false);

  protected onNavigate(): void {
    if (!this.isDesktop()) this.mobileOpen.set(false);
  }
}
