import { Injectable, effect, signal } from '@angular/core';

const KEY = 'smartsport_theme';
type Mode = 'light' | 'dark';

function initialMode(): Mode {
  const saved = localStorage.getItem(KEY);
  if (saved === 'light' || saved === 'dark') {
    return saved;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

@Injectable({ providedIn: 'root' })
export class Theme {
  readonly mode = signal<Mode>(initialMode());

  constructor() {
    effect(() => {
      document.documentElement.setAttribute('data-theme', this.mode());
      localStorage.setItem(KEY, this.mode());
    });
  }

  toggle(): void {
    this.mode.update((m) => (m === 'dark' ? 'light' : 'dark'));
  }
}