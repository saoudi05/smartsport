import { Component, inject } from '@angular/core';

import { Theme } from '../core/theme';

/** Bouton clair / sombre : une icone, avec libelle accessible. */
@Component({
  selector: 'app-theme-toggle',
  template: `
    <button class="toggle" type="button" (click)="theme.toggle()"
            [attr.aria-label]="theme.mode() === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'"
            [attr.title]="theme.mode() === 'dark' ? 'Mode clair' : 'Mode sombre'">
      @if (theme.mode() === 'dark') {
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      } @else {
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" /></svg>
      }
    </button>
  `,
  styles: [
    `
      .toggle { width: 44px; height: 44px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface); color: var(--text); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
      .toggle:hover { border-color: var(--accent-text); color: var(--accent-text); }
      svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    `,
  ],
})
export class ThemeToggle {
  theme = inject(Theme);
}