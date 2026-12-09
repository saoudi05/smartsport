// src/app/app.ts
import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { Auth } from './core/auth';
import { Theme } from './core/theme';
import { Sidebar } from './layout/sidebar';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Sidebar],
  template: `
    <div class="shell" [class.guest]="!auth.isLoggedIn()">
      @if (auth.isLoggedIn()) {
        <app-sidebar />
      }
      <main><router-outlet /></main>
    </div>
  `,
  styles: [
    `
      .shell { display: grid; grid-template-columns: 260px minmax(0, 1fr); min-height: 100vh; }
      .shell.guest { display: block; }
      main { padding: 28px 40px 64px; min-width: 0; max-width: 1280px; width: 100%; }
      .guest main { padding: 0; max-width: none; }
      @media (max-width: 900px) {
        .shell { grid-template-columns: 1fr; }
        main { padding: 20px 16px 48px; }
      }
    `,
  ],
})
export class App {
  protected readonly auth = inject(Auth);
  private readonly theme = inject(Theme); // initialise le theme clair/sombre
}