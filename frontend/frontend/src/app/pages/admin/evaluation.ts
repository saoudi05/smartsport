import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AdminSettings } from '../../core/admin-settings';
import { Api } from '../../core/api';
import { EvalResult } from '../../core/models';
import { DataSourceSwitch } from '../../shared/data-source-switch';

type MetricKey = 'precision' | 'recall' | 'hit_rate' | 'ndcg' | 'coverage';

@Component({
  selector: 'app-admin-evaluation',
  imports: [DatePipe, FormsModule, DataSourceSwitch],
  template: `
    <span class="eyebrow">ADMINISTRATION</span>
    <div class="head">
      <h1>Évaluation</h1>
      <app-data-source />
    </div>
    <p class="muted intro">
      On retire quelques contenus aimés de chaque utilisateur, puis on mesure si chaque moteur les retrouve dans son top-K.
      Avec peu d'utilisateurs, les écarts restent incertains : regarde la marge ± avant de conclure.
    </p>

    <form class="panel params" (ngSubmit)="run()">
      <label for="k">K (taille du top)
        <input id="k" class="input" type="number" name="k" min="1" max="30" [(ngModel)]="k" />
      </label>
      <label for="th">Seuil « positif » (0–1)
        <input id="th" class="input" type="number" name="th" min="0.1" max="1" step="0.1" [(ngModel)]="threshold" />
      </label>
      <label for="mu">Utilisateurs max
        <input id="mu" class="input" type="number" name="mu" min="10" max="400" [(ngModel)]="maxUsers" />
      </label>
      <label for="sd">Seed
        <input id="sd" class="input" type="number" name="sd" [(ngModel)]="seed" />
      </label>
      <button class="btn" type="submit" [disabled]="running()">{{ running() ? 'Calcul…' : "Lancer l'évaluation" }}</button>
    </form>

    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

    @if (result(); as r) {
      <div class="meta muted">
        Source : {{ sourceLabel(r.config.data) }} · {{ r.users_evaluated }} utilisateur(s) évalué(s) sur {{ r.users_in_matrix }} ·
        K={{ r.config.k }} · seuil {{ r.config.threshold }} · {{ r.seconds }} s · {{ r.ran_at | date: 'dd/MM/yyyy HH:mm' }}
      </div>
      @for (w of r.warnings; track w) {
        <p class="warn" role="status">⚠ {{ w }}</p>
      }

      <div class="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Moteur</th>
              @for (m of metrics; track m.k) { <th>{{ m.l }}</th> }
            </tr>
          </thead>
          <tbody>
            @for (row of r.results; track row.algorithm) {
              <tr>
                <td><strong>{{ row.name }}</strong><br /><span class="muted fam">{{ row.family }}</span></td>
                @for (m of metrics; track m.k) {
                  <td [class.best]="isBest(r, row.algorithm, m.k)">
                    {{ value(row.metrics, m.k) }}
                    @if (m.k !== 'coverage') { <span class="ci muted">± {{ value(row.ci95, m.k) }}</span> }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
      <p class="muted note">En vert : meilleure valeur de la colonne. Si deux moteurs sont dans la marge ±, ne conclus pas qu'un moteur est meilleur.</p>
    } @else if (!running()) {
      <p class="muted">Aucune évaluation enregistrée. Lance-en une.</p>
    }
  `,
  styles: [
    `
      .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; margin-bottom: 12px; }
      h1 { font-size: 56px; }
      .intro { max-width: 720px; margin: 0 0 20px; }
      .params { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-end; padding: 18px; margin-bottom: 20px; }
      label { display: flex; flex-direction: column; gap: 6px; color: var(--muted); font: 500 13px Inter, sans-serif; }
      label .input { width: 150px; }
      .meta { margin-bottom: 10px; font-size: 13px; }
      .warn { background: var(--surface-2); border-left: 4px solid var(--accent); padding: 10px 14px; border-radius: 8px; margin: 8px 0; }
      .table-wrap { overflow-x: auto; }
      table { width: 100%; border-collapse: collapse; }
      th, td { padding: 12px 14px; text-align: left; border-bottom: 1px solid var(--line); white-space: nowrap; }
      th { font: 600 12px Inter, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
      .fam { font-size: 12px; }
      .ci { font-size: 12px; margin-left: 4px; }
      .best { color: var(--accent-text); font-weight: 700; }
      .note { font-size: 13px; margin-top: 10px; }
    `,
  ],
})
export class AdminEvaluation {
  private api = inject(Api);
  private settings = inject(AdminSettings);

  k = 10;
  threshold = 0.5;
  maxUsers = 150;
  seed = 42;
  running = signal(false);
  error = signal('');
  result = signal<EvalResult | null>(null);

  readonly metrics: { k: MetricKey; l: string }[] = [
    { k: 'precision', l: 'Précision@K' },
    { k: 'recall', l: 'Rappel@K' },
    { k: 'hit_rate', l: 'Hit rate' },
    { k: 'ndcg', l: 'NDCG@K' },
    { k: 'coverage', l: 'Couverture' },
  ];

  constructor() {
    this.api.lastEvaluation().subscribe({ next: (r) => this.result.set(r), error: () => {} });
  }

  run(): void {
    this.error.set('');
    this.running.set(true);
    this.api
      .runEvaluation({
        data: this.settings.dataSource() ?? undefined,
        k: this.k, threshold: this.threshold, max_users: this.maxUsers, seed: this.seed,
      })
      .subscribe({
        next: (r) => { this.result.set(r); this.running.set(false); },
        error: (e) => {
          this.running.set(false);
          this.error.set(e.status === 422 ? 'Paramètres invalides (K 1–30, seuil 0.1–1, utilisateurs 10–400).' : "L'évaluation a échoué.");
        },
      });
  }

  value(m: Partial<Record<MetricKey, number>>, key: MetricKey): string {
    return (m[key] ?? 0).toFixed(3);
  }

  isBest(r: EvalResult, id: string, key: MetricKey): boolean {
    const vals = r.results.map((x) => x.metrics[key] ?? 0);
    const best = Math.max(...vals);
    const mine = r.results.find((x) => x.algorithm === id)?.metrics[key] ?? 0;
    return best > 0 && mine === best;
  }

  sourceLabel(d: string): string {
    return d === 'real' ? 'données réelles' : d === 'synthetic' ? 'données synthétiques' : 'réelles + synthétiques';
  }
}