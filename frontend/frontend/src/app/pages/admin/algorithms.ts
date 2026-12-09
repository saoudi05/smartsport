import { Component, computed, effect, inject, signal, untracked } from '@angular/core';

import { AdminSettings } from '../../core/admin-settings';
import { Api } from '../../core/api';
import { AdminUser, AlgorithmInfo, Reco } from '../../core/models';
import { ContentCard } from '../../shared/content-card';
import { DataSourceSwitch } from '../../shared/data-source-switch';

const FAMILIES: Record<string, string> = {
  baseline: 'Référence',
  contenu: 'Contenu',
  collaboratif: 'Collaboratif',
  hybride: 'Hybride',
};

@Component({
  selector: 'app-admin-algorithms',
  imports: [ContentCard, DataSourceSwitch],
  template: `
    <span class="eyebrow">ADMINISTRATION</span>
    <div class="head">
      <h1>Algorithmes</h1>
      <app-data-source />
    </div>
    <p class="muted lead">
      Choisis un moteur : les recommandations ci-dessous sont celles qu'il produit pour l'utilisateur sélectionné,
      à partir de ses interactions (clics, vues, favoris, notes).
    </p>

    <div class="bar" role="group" aria-label="Moteurs de recommandation">
      @for (a of algos(); track a.id) {
        <button class="seg" [class.on]="selectedId() === a.id" [disabled]="!a.available"
                [attr.aria-pressed]="selectedId() === a.id" [title]="a.available ? a.summary : a.unavailable_reason"
                (click)="select(a.id)">
          <small>{{ family(a.family) }}</small>
          <span>{{ a.name }}</span>
          @if (activeId() === a.id) { <em>● actif pour les utilisateurs</em> }
        </button>
      }
    </div>
    @if (randomPick()) {
      <p class="muted hint">🎲 Moteur choisi au hasard à l'ouverture. Clique sur un autre pour comparer.</p>
    }

    <div class="toolbar">
      <label for="user">Recommandations pour
        <select id="user" class="input" (change)="setUser(+u.value)" #u>
          @for (x of users(); track x.id) {
            <option [value]="x.id" [selected]="x.id === userId()">
              {{ x.name || x.email }} · {{ x.email }} · {{ x.interactions }} interaction(s){{ x.synthetic ? ' · synthétique' : '' }}
            </option>
          }
        </select>
      </label>
      <button class="btn" [disabled]="!selectedId() || selectedId() === activeId()" (click)="activate()">
        Utiliser comme moteur actif
      </button>
    </div>
    @if (message()) { <p class="msg" role="status">{{ message() }}</p> }

    <div class="layout">
      @if (selected(); as a) {
        <aside class="panel info">
          <h2>{{ a.name }}</h2>
          <p>{{ a.summary }}</p>
          <h3>Étapes</h3>
          <ol>@for (s of a.steps; track s) { <li>{{ s }}</li> }</ol>
          <h3>Limites</h3>
          <ul>@for (l of a.limits; track l) { <li>{{ l }}</li> }</ul>
          @if (a.params.length) {
            <h3>Paramètres (valeurs par défaut)</h3>
            <ul class="params">
              @for (p of a.params; track p.key) {
                <li><span>{{ p.label }}</span><strong>{{ p.default }}</strong></li>
              }
            </ul>
          }
        </aside>
      }

      <section>
        <div class="meta muted">
          @if (reco(); as r) {
            Source : {{ sourceLabel(r.data_source) }} · {{ r.users_in_matrix }} utilisateur(s) avec interactions
          }
        </div>
        @if (reco(); as r) {
          @if (r.reason) { <p class="note">{{ r.reason }}</p> }
          <div class="grid">
            @for (item of r.items; track item.id) {
              <app-content-card [content]="item" [reason]="item.reason" [score]="item.score" />
            }
          </div>
          @if (!r.items.length) { <p class="muted">Aucune recommandation.</p> }
        } @else if (loading()) {
          <p class="muted">Calcul en cours…</p>
        }
      </section>
    </div>
  `,
  styles: [
    `
      .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
      h1 { font-size: 56px; }
      .lead { max-width: 760px; line-height: 1.5; }
      .bar { display: flex; flex-wrap: wrap; gap: 8px; margin: 18px 0 6px; padding: 8px; background: var(--surface); border: 1px solid var(--line); border-radius: 18px; }
      .seg { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 10px 16px; min-height: 56px; border: 1px solid transparent; border-radius: 12px; background: transparent; color: var(--text); cursor: pointer; text-align: left; font: 600 14px Inter, sans-serif; }
      .seg small { font: 600 10px Inter, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
      .seg em { font: 600 11px Inter, sans-serif; font-style: normal; color: var(--accent-text); }
      .seg:hover:not(:disabled) { border-color: var(--line); background: var(--surface-2); }
      .seg.on { background: var(--accent); color: var(--on-accent); }
      .seg.on small, .seg.on em { color: var(--on-accent); }
      .seg:disabled { opacity: .45; cursor: not-allowed; }
      .hint { margin: 4px 0 0; font-size: 13px; }
      .toolbar { display: flex; gap: 14px; align-items: flex-end; flex-wrap: wrap; margin: 20px 0 8px; }
      .toolbar label { display: flex; flex-direction: column; gap: 6px; color: var(--muted); font: 500 13px Inter, sans-serif; flex: 1; min-width: 260px; }
      .msg { color: var(--accent-text); font-weight: 600; }
      .layout { display: grid; grid-template-columns: 340px 1fr; gap: 28px; align-items: start; margin-top: 12px; }
      .info { padding: 22px; position: sticky; top: 20px; }
      .info h2 { font-size: 30px; margin-bottom: 8px; }
      .info h3 { font-size: 18px; margin: 18px 0 6px; color: var(--accent-text); }
      .info p, .info li { line-height: 1.5; font-size: 14px; color: var(--muted); }
      .info ol, .info ul { padding-left: 20px; margin: 0; }
      .params { list-style: none; padding: 0 !important; }
      .params li { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-bottom: 1px solid var(--line); }
      .params strong { color: var(--text); }
      .meta { font-size: 13px; margin-bottom: 8px; }
      .note { background: var(--surface-2); border-radius: 12px; padding: 10px 14px; font-size: 14px; }
      @media (max-width: 1100px) { .layout { grid-template-columns: 1fr; } .info { position: static; } }
    `,
  ],
})
export class AdminAlgorithms {
  private api = inject(Api);
  readonly settings = inject(AdminSettings);

  algos = signal<AlgorithmInfo[]>([]);
  activeId = signal('');
  selectedId = signal('');
  randomPick = signal(false);
  users = signal<AdminUser[]>([]);
  userId = signal<number | null>(null);
  reco = signal<Reco | null>(null);
  loading = signal(false);
  message = signal('');
  selected = computed(() => this.algos().find((a) => a.id === this.selectedId()) ?? null);

  private request = 0;

  constructor() {
    this.api.adminAlgorithms().subscribe({
      next: (r) => {
        this.algos.set(r.algorithms);
        this.activeId.set(r.active);
        const usable = r.algorithms.filter((a) => a.available);
        const pick = usable[Math.floor(Math.random() * usable.length)];
        if (pick) {
          this.selectedId.set(pick.id);
          this.randomPick.set(true);
          this.preview();
        }
      },
    });
    effect(() => {
      const data = this.settings.dataSource();
      if (data) untracked(() => this.loadUsers(data));
    });
  }

  family(key: string): string {
    return FAMILIES[key] ?? key;
  }

  sourceLabel(data?: string): string {
    return data === 'real' ? 'données réelles' : data === 'synthetic' ? 'données synthétiques' : 'réelles + synthétiques';
  }

  select(id: string): void {
    this.selectedId.set(id);
    this.randomPick.set(false);
    this.preview();
  }

  setUser(id: number): void {
    this.userId.set(id);
    this.preview();
  }

  activate(): void {
    this.api.setActiveAlgorithm(this.selectedId()).subscribe({
      next: () => {
        this.activeId.set(this.selectedId());
        this.message.set('Moteur actif mis à jour : les utilisateurs verront ses recommandations.');
      },
      error: (e) => this.message.set(e.error?.detail ?? 'Impossible de changer le moteur.'),
    });
  }

  private loadUsers(data: string): void {
    this.api.adminUsers({ data, limit: 100 }).subscribe({
      next: (list) => {
        this.users.set(list);
        if (!list.some((u) => u.id === this.userId())) {
          this.userId.set(list.find((u) => u.interactions > 0)?.id ?? list[0]?.id ?? null);
        }
        this.preview();
      },
    });
  }

  private preview(): void {
    const algorithm = this.selectedId();
    const user = this.userId();
    if (!algorithm || !user) return;
    const current = ++this.request;
    this.loading.set(true);
    this.api.adminPreview(algorithm, user, 8).subscribe({
      next: (r) => {
        if (current !== this.request) return;
        this.reco.set(r);
        this.loading.set(false);
      },
      error: () => current === this.request && this.loading.set(false),
    });
  }
}