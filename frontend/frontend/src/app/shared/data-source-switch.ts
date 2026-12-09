import { Component, inject } from '@angular/core';

import { AdminSettings } from '../core/admin-settings';
import { DataSource } from '../core/models';

@Component({
  selector: 'app-data-source',
  template: `
    <div class="wrap" role="radiogroup" aria-label="Source des données">
      <span class="muted label">Données</span>
      @for (o of options; track o.v) {
        <button class="chip" role="radio" [attr.aria-checked]="settings.dataSource() === o.v"
                [class.on]="settings.dataSource() === o.v" (click)="settings.set(o.v)">{{ o.l }}</button>
      }
    </div>
    <p class="muted hint">S'applique au moteur de recommandation et aux analytics.</p>
  `,
  styles: [
    `
      .wrap { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .label { font: 600 12px Inter, sans-serif; letter-spacing: .1em; text-transform: uppercase; }
      .hint { margin: 6px 0 0; font-size: 12px; }
    `,
  ],
})
export class DataSourceSwitch {
  settings = inject(AdminSettings);
  readonly options: { v: DataSource; l: string }[] = [
    { v: 'real', l: 'Réelles' },
    { v: 'synthetic', l: 'Synthétiques' },
    { v: 'all', l: 'Les deux' },
  ];

  constructor() {
    this.settings.load();
  }
}