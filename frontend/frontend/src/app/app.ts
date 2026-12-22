import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { Auth } from './core/auth';
import { Theme } from './core/theme';
import { Sidebar } from './layout/sidebar';
import { Footer } from './shared/footer';
import { ThemeToggle } from './shared/theme-toggle';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Sidebar, Footer, ThemeToggle],
  template: `
    <div class="shell" [class.guest]="!auth.isLoggedIn()">
      @if (auth.isLoggedIn()) {
        <app-sidebar />
        <div class="col">
          <header class="topbar">
            <span class="hello muted">Bonjour, {{ auth.user()?.name || auth.user()?.email }}</span>
            <app-theme-toggle />
          </header>
          <main><router-outlet /></main>
          <app-footer />
        </div>
      } @else {
        <main><router-outlet /></main>
      }
    </div>
  `,
  styles: [
    `
      .shell { display: grid; grid-template-columns: 260px minmax(0, 1fr); min-height: 100vh; }
      .shell.guest { display: block; }
      .col { padding: 0 40px; min-width: 0; max-width: 1360px; width: 100%; }
      .topbar { display: flex; align-items: center; justify-content: flex-end; gap: 14px; padding: 16px 0 0; }
      main { padding: 12px 0 0; min-width: 0; }
      .guest main { padding: 0; }
      @media (max-width: 900px) {
        .shell { grid-template-columns: 1fr; }
        .col { padding: 0 16px; }
      }
    `,
  ],
})
export class App {
  protected readonly auth = inject(Auth);
  private readonly theme = inject(Theme); // initialise le theme clair/sombre
}