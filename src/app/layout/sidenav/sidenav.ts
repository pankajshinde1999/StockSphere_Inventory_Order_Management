import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/auth/auth.service';
import { NAV_ITEMS, NavItem } from '../nav-items';

interface NavGroup {
  section: string | null;
  items: NavItem[];
}

/** Role-filtered navigation menu. */
@Component({
  selector: 'app-sidenav',
  imports: [RouterLink, RouterLinkActive, MatListModule, MatIconModule],
  templateUrl: './sidenav.html',
  styleUrl: './sidenav.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Sidenav {
  private readonly auth = inject(AuthService);
  readonly navigate = output<void>();

  protected readonly groups = computed<NavGroup[]>(() => {
    const role = this.auth.role();
    const visible = NAV_ITEMS.filter((i) => !!role && i.roles.includes(role));
    const groups: NavGroup[] = [];
    for (const item of visible) {
      const section = item.section ?? null;
      const last = groups.at(-1);
      if (last && last.section === section) last.items.push(item);
      else groups.push({ section, items: [item] });
    }
    return groups;
  });
}
