import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';

type ThemePreference = 'auto' | 'light' | 'dark';

const STORAGE_KEY = 'pametna-saksija-theme';

function isThemePreference(value: string | null): value is ThemePreference {
  return value === 'auto' || value === 'light' || value === 'dark';
}

@Injectable({ providedIn: 'root' })
export class DashboardTheme {
  private readonly document = inject(DOCUMENT);
  private readonly scheme = this.document.defaultView?.matchMedia('(prefers-color-scheme: dark)');
  private readonly selected = signal<ThemePreference>('auto');
  private readonly systemDark = signal(this.scheme?.matches ?? false);

  readonly preference = this.selected.asReadonly();
  readonly dark = computed(() => {
    const preference = this.selected();
    return preference === 'auto' ? this.systemDark() : preference === 'dark';
  });

  constructor() {
    try {
      const stored = this.document.defaultView?.localStorage.getItem(STORAGE_KEY) ?? null;
      if (isThemePreference(stored)) this.apply(stored);
    } catch {
      // Auto remains usable when storage is unavailable.
    }

    const update = (event: MediaQueryListEvent) => this.systemDark.set(event.matches);
    this.scheme?.addEventListener('change', update);
    inject(DestroyRef).onDestroy(() => this.scheme?.removeEventListener('change', update));
  }

  select(value: string): void {
    if (!isThemePreference(value)) return;
    this.apply(value);
    try {
      this.document.defaultView?.localStorage.setItem(STORAGE_KEY, value);
    } catch {
      // The selection still applies to the current page.
    }
  }

  private apply(preference: ThemePreference): void {
    this.selected.set(preference);
    this.document.documentElement.dataset['theme'] = preference;
  }
}
