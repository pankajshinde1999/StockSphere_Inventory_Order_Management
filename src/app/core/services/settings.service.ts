import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { API_CONFIG } from '../config/api.config';
import { PAGE_SIZE_OPTIONS } from '../models';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface AppSettings {
  displayName: string;
  theme: ThemeMode;
  pageSize: number;
  defaultWarehouseId: number | null;
}

const KEY = 'ss.settings';

/** User preferences persisted in localStorage and exposed as signals (§4.11). */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly document = inject(DOCUMENT);
  private readonly defaults: AppSettings = {
    displayName: '',
    theme: 'light',
    pageSize: inject(API_CONFIG).defaultPageSize,
    defaultWarehouseId: null,
  };

  private readonly _settings = signal<AppSettings>(this.load());
  readonly settings = this._settings.asReadonly();
  readonly theme = computed(() => this._settings().theme);
  readonly pageSize = computed(() => this._settings().pageSize);
  readonly displayName = computed(() => this._settings().displayName);
  readonly defaultWarehouseId = computed(() => this._settings().defaultWarehouseId);
  readonly isDark = computed(() => {
    const t = this._settings().theme;
    return t === 'dark' || (t === 'system' && !!this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)').matches);
  });

  constructor() {
    effect(() => {
      this.document.documentElement.classList.toggle('dark', this.isDark());
      localStorage.setItem(KEY, JSON.stringify(this._settings()));
    });
  }

  update(patch: Partial<AppSettings>): void {
    this._settings.update((s) => ({ ...s, ...patch }));
  }

  toggleTheme(): void {
    this.update({ theme: this.isDark() ? 'light' : 'dark' });
  }

  reset(): void {
    this._settings.set({ ...this.defaults });
  }

  private load(): AppSettings {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      if (!parsed || typeof parsed !== 'object') return { ...this.defaults };
      const p = parsed as Partial<AppSettings>;
      return {
        displayName: typeof p.displayName === 'string' ? p.displayName : this.defaults.displayName,
        theme: p.theme === 'dark' || p.theme === 'system' || p.theme === 'light' ? p.theme : this.defaults.theme,
        pageSize: PAGE_SIZE_OPTIONS.some((s) => s === p.pageSize) ? (p.pageSize as number) : this.defaults.pageSize,
        defaultWarehouseId: typeof p.defaultWarehouseId === 'number' ? p.defaultWarehouseId : null,
      };
    } catch {
      return { ...this.defaults };
    }
  }
}
