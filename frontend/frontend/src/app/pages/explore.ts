import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { Api } from '../core/api';
import { ContentPage, Facets } from '../core/models';
import { ContentCard } from '../shared/content-card';
import { SPORTS } from '../shared/format';

type Filters = { sport: string; level: string; duration: string; type: string; sort: string; q: string };
type ToggleKey = 'sport' | 'level' | 'duration' | 'type';

@Component({
  selector: 'app-explore',
  imports: [ContentCard],
  template: `
    <span class="eyebrow">À EXPLORER</span>
    <h1>Le catalogue</h1>

    <div class="layout">
      <aside class="panel filters" aria-label="Filtres">
        <h3>Filtres</h3>
        <div class="group">
          <span class="muted">SPORT</span>
          <div class="row">
            @for (s of sports; track s) {
              <button class="chip" [class.on]="filters().sport === s" [disabled]="off('sport', s)" (click)="toggle('sport', s)">{{ s }}<span class="n">{{ count('sport', s) }}</span></button>
            }
          </div>
        </div>
        <div class="group">
          <span class="muted">NIVEAU</span>
          <div class="row">
            @for (l of levels; track l.v) {
              <button class="chip" [class.on]="filters().level === l.v" [disabled]="off('level', l.v)" (click)="toggle('level', l.v)">{{ l.l }}<span class="n">{{ count('level', l.v) }}</span></button>
            }
          </div>
        </div>
        <div class="group">
          <span class="muted">DURÉE</span>
          <div class="row">
            @for (d of durations; track d.v) {
              <button class="chip" [class.on]="filters().duration === d.v" [disabled]="off('duration', d.v)" (click)="toggle('duration', d.v)">{{ d.l }}<span class="n">{{ count('duration', d.v) }}</span></button>
            }
          </div>
        </div>
        <div class="group">
          <span class="muted">TYPE</span>
          <div class="row">
            @for (t of types; track t.v) {
              <button class="chip" [class.on]="filters().type === t.v" [disabled]="off('type', t.v)" (click)="toggle('type', t.v)">{{ t.l }}<span class="n">{{ count('type', t.v) }}</span></button>
            }
          </div>
        </div>
      </aside>

      <section>
        <div class="toolbar">
          <input #q class="input" aria-label="Rechercher" placeholder="Rechercher une séance, un exercice…" [value]="filters().q" (keyup.enter)="search(q.value)" />
          <button class="btn" (click)="search(q.value)">Rechercher</button>
          <select #s class="input sort" aria-label="Trier par" (change)="setSort(s.value)">
            @for (o of sorts; track o.v) {
              <option [value]="o.v" [selected]="filters().sort === o.v">{{ o.l }}</option>
            }
          </select>
        </div>

        @if (data(); as d) {
          <p class="muted">{{ d.total }} contenu(s)</p>
          <div class="grid">
            @for (c of d.items; track c.id) {
              <app-content-card [content]="c" />
            }
          </div>
          @if (d.items.length === 0) {
            <p>Aucun contenu ne correspond à ta recherche.</p>
          }
          <div class="pager">
            <button class="btn ghost" [disabled]="page() <= 1" (click)="go(-1)">← Précédent</button>
            <span class="muted">Page {{ page() }} / {{ totalPages() }}</span>
            <button class="btn ghost" [disabled]="page() >= totalPages()" (click)="go(1)">Suivant →</button>
          </div>
        } @else if (loading()) {
          <p class="muted">Chargement…</p>
        }
      </section>
    </div>
  `,
  styles: [
    `
      h1 { font-size: 56px; margin-bottom: 20px; }
      .layout { display: grid; grid-template-columns: 280px 1fr; gap: 28px; align-items: start; }
      .filters { padding: 20px; display: flex; flex-direction: column; gap: 20px; position: sticky; top: 20px; }
      .filters h3 { font-size: 26px; }
      .group { display: flex; flex-direction: column; gap: 10px; font: 600 11px Inter, sans-serif; letter-spacing: .1em; }
      .row { display: flex; flex-wrap: wrap; gap: 8px; }
      .toolbar { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
      .toolbar .input:first-child { flex: 1; min-width: 200px; }
      .sort { width: auto; }
      .chip { display: inline-flex; align-items: center; gap: 8px; }
      .chip:disabled { opacity: .4; cursor: not-allowed; }
      .n { font: 600 12px Inter, sans-serif; opacity: .65; }
      .reset { align-self: flex-start; }
      .pager { display: flex; justify-content: center; align-items: center; gap: 18px; margin-top: 28px; }
      @media (max-width: 1000px) { .layout { grid-template-columns: 1fr; } .filters { position: static; } }
    `,
  ],
})
export class Explore {
  private api = inject(Api);
  private route = inject(ActivatedRoute);

  readonly sports = SPORTS;
  readonly levels = [
    { v: 'beginner', l: 'Débutant' },
    { v: 'intermediate', l: 'Intermédiaire' },
    { v: 'advanced', l: 'Avancé' },
  ];
  readonly durations = [
    { v: 'short', l: '< 10 min' },
    { v: 'medium', l: '10 à 30 min' },
    { v: 'long', l: '> 30 min' },
  ];
  readonly types = [
    { v: 'video', l: 'Vidéos' },
    { v: 'exercise', l: 'Exercices' },
    { v: 'program', l: 'Programmes' },
    { v: 'article', l: 'Articles' },
  ];
  readonly sorts = [
    { v: 'popular', l: 'Popularité' },
    { v: 'rating', l: 'Mieux notés' },
    { v: 'recent', l: 'Récents' },
    { v: 'duration', l: 'Durée' },
  ];

  filters = signal<Filters>({
    sport: this.route.snapshot.queryParamMap.get('sport') ?? '',
    level: '',
    duration: '',
    type: '',
    sort: 'popular',
    q: '',
  });
  page = signal(1);
  data = signal<ContentPage | null>(null);
  facets = signal<Facets | null>(null);
  loading = signal(true);
  totalPages = computed(() => {
    const d = this.data();
    return d ? Math.max(1, Math.ceil(d.total / d.page_size)) : 1;
  });

  constructor() {
    this.load();
  }

  /** Nombre de contenus si on choisit ce filtre (les autres filtres restant appliques). */
  count(key: ToggleKey, value: string): number | string {
    return this.facets()?.[key]?.[value] ?? 0;
  }

  /** Un filtre qui donnerait une page vide est grise, sauf s'il est deja actif. */
  off(key: ToggleKey, value: string): boolean {
    return this.facets() !== null && this.filters()[key] !== value && Number(this.count(key, value)) === 0;
  }

  toggle(key: ToggleKey, value: string): void {
    this.filters.update((f) => ({ ...f, [key]: f[key] === value ? '' : value }));
    this.reload();
  }

  setSort(sort: string): void {
    this.filters.update((f) => ({ ...f, sort }));
    this.reload();
  }

  search(q: string): void {
    this.filters.update((f) => ({ ...f, q: q.trim() }));
    this.reload();
  }

  go(delta: number): void {
    this.page.update((p) => p + delta);
    this.load();
    window.scrollTo({ top: 0 });
  }

  private reload(): void {
    this.page.set(1);
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    const { sport, level, duration, type, q } = this.filters();
    this.api.facets({ sport, level, duration, type, q }).subscribe({ next: (f) => this.facets.set(f), error: () => {} });
    this.api.contents({ ...this.filters(), page: this.page(), page_size: 12 }).subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}