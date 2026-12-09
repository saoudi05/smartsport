import { Injectable, inject, signal } from '@angular/core';

import { Api } from './api';
import { DataSource } from './models';

/** Source de donnees commune au moteur et aux analytics (reelles / synthetiques / les deux). */
@Injectable({ providedIn: 'root' })
export class AdminSettings {
  private api = inject(Api);
  readonly dataSource = signal<DataSource | null>(null);

  load(): void {
    if (this.dataSource()) return;
    this.api.adminSettings().subscribe({ next: (s) => this.dataSource.set(s.data_source), error: () => {} });
  }

  set(value: DataSource): void {
    this.api.setDataSource(value).subscribe({ next: () => this.dataSource.set(value) });
  }
}