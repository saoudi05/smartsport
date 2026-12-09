import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Api } from '../core/api';
import { Content } from '../core/models';
import { ContentCard } from '../shared/content-card';

@Component({
  selector: 'app-favorites',
  imports: [ContentCard, RouterLink],
  template: `
    <span class="eyebrow">TA SÉLECTION</span>
    <h1>Mes favoris</h1>
    @if (loaded()) {
      @if (items().length) {
        <div class="grid">
          @for (c of items(); track c.id) {
            <app-content-card [content]="c" />
          }
        </div>
      } @else {
        <p class="muted">Aucun favori pour l'instant. <a class="link" routerLink="/explore">Explorer le catalogue →</a></p>
      }
    }
  `,
  styles: [
    `
      h1 { font-size: 56px; margin-bottom: 24px; }
      .link { color: var(--accent-text); font-weight: 600; }
    `,
  ],
})
export class Favorites {
  items = signal<Content[]>([]);
  loaded = signal(false);

  constructor() {
    inject(Api).favorites().subscribe({
      next: (list) => {
        this.items.set(list);
        this.loaded.set(true);
      },
      error: () => this.loaded.set(true),
    });
  }
}