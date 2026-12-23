import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AdminSettings } from '../../core/admin-settings';
import { errorText } from '../../core/admin-crud';
import { DashboardApi, DashboardData, Kpi } from '../../core/dashboard';
import { DataSource } from '../../core/models';
import { DataSourceSwitch } from '../../shared/data-source-switch';
import { DayChart } from '../../shared/day-chart';
import { typeLabel } from '../../shared/format';

@Component({
  selector: 'app-admin-dashboard',
  imports: [DatePipe, RouterLink, DataSourceSwitch, DayChart],
  template: `
    <span class="eyebrow">ADMINISTRATION</span>
    <div class="head">
      <h1>Tableau de bord</h1>
      <app-data-source />
    </div>

    <div class="row" role="radiogroup" aria-label="Période">
      @for (d of periods; track d) {
        <button class="chip" role="radio" [attr.aria-checked]="days() === d" [class.on]="days() === d" (click)="days.set(d)">{{ d }} jours</button>
      }
      <span class="muted small">Comparés aux {{ days() }} jours d'avant.</span>
      @if (loading()) { <span class="muted" role="status">Chargement…</span> }
    </div>

    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

    @if (data(); as d) {
      <div class="kpis">
        @for (k of kpis(); track k.label) {
          <div class="panel kpi">
            <span class="muted">{{ k.label }}</span>
            <strong>{{ k.value }}</strong>
            <span class="muted small">{{ k.change }}</span>
          </div>
        }
      </div>

      <section class="panel box">
        <div class="bar-head">
          <h2>Activité par jour</h2>
          <div class="row tight" role="radiogroup" aria-label="Mesure">
            <button class="chip" role="radio" [attr.aria-checked]="metric() === 'interactions'" [class.on]="metric() === 'interactions'" (click)="metric.set('interactions')">Interactions</button>
            <button class="chip" role="radio" [attr.aria-checked]="metric() === 'users'" [class.on]="metric() === 'users'" (click)="metric.set('users')">Utilisateurs actifs</button>
          </div>
        </div>
        <app-day-chart [data]="series()" [unit]="metric() === 'users' ? 'utilisateur(s) actif(s)' : 'interaction(s)'" />
        <details>
          <summary>Voir les chiffres en tableau</summary>
          <div class="scroll days">
            <table>
              <thead><tr><th>Jour</th><th class="num">Interactions</th><th class="num">Utilisateurs actifs</th></tr></thead>
              <tbody>
                @for (x of d.daily; track x.day) {
                  <tr><td>{{ x.day | date: 'dd/MM/yyyy' }}</td><td class="num">{{ x.interactions }}</td><td class="num">{{ x.users }}</td></tr>
                }
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <div class="cols">
        <section class="panel box">
          <h2>Sports les plus suivis</h2>
          @for (s of d.sports; track s.sport) {
            <div class="line"><span>{{ s.sport }}</span><span class="track"><span class="bar" [style.width.%]="(100 * s.interactions) / d.sports[0].interactions"></span></span><b>{{ s.interactions }}</b></div>
          } @empty { <p class="muted">Aucune interaction sur cette période.</p> }
        </section>

        <section class="panel box">
          <h2>Parcours des vidéos</h2>
          @if (d.videos.opened) {
            @for (s of steps(); track s.label) {
              <div class="line wide"><span>{{ s.label }}</span><span class="track"><span class="bar" [style.width.%]="s.pct"></span></span><b>{{ s.n }} · {{ s.pct }} %</b></div>
            }
            <p class="muted small">Un même utilisateur sur une même vidéo compte une seule fois.</p>
          } @else { <p class="muted">Aucune vidéo ouverte sur cette période.</p> }
        </section>
      </div>

      <section class="panel box">
        <h2>Contenus les plus suivis</h2>
        @if (d.top_contents.length) {
          <div class="scroll">
            <table>
              <thead><tr><th>Contenu</th><th>Type</th><th>Sport</th><th class="num">Utilisateurs</th></tr></thead>
              <tbody>
                @for (c of d.top_contents; track c.content_id) {
                  <tr>
                    <td class="strong">@if (c.is_published) { <a [routerLink]="['/content', c.content_id]">{{ c.title }}</a> } @else { {{ c.title }} <span class="muted">(masqué)</span> }</td>
                    <td>{{ typeLabel(c.type) }}</td><td>{{ c.sport }}</td><td class="num">{{ c.users }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else { <p class="muted">Aucun contenu consulté sur cette période.</p> }
      </section>

      <div class="cols three">
        <section class="panel box">
          <h2>Moteur actif</h2>
          <p class="strong">{{ d.engine.name }}</p>
          @if (d.engine.best_name) {
            <p>Dernière évaluation, le {{ d.engine.evaluated_at | date: 'dd/MM/yyyy' }} : meilleur NDCG pour « {{ d.engine.best_name }} » ({{ d.engine.best_ndcg?.toFixed(3) }}), sur {{ d.engine.users_evaluated }} utilisateur(s).</p>
          } @else { <p class="muted">Aucune évaluation enregistrée.</p> }
          <a class="go" [routerLink]="d.engine.best_name ? '/admin/algorithms' : '/admin/evaluation'">{{ d.engine.best_name ? 'Choisir le moteur' : 'Lancer une évaluation' }} →</a>
        </section>
        <section class="panel box">
          <h2>Catalogue</h2>
          <p>{{ d.catalogue.published }} contenu(s) publié(s), {{ d.catalogue.hidden }} masqué(s).</p>
          <p>{{ d.catalogue.never_used }} contenu(s) publié(s) sans aucune interaction depuis le début.</p>
          <a class="go" routerLink="/admin/contents">Gérer les contenus →</a>
        </section>
        <section class="panel box">
          <h2>Comptes</h2>
          <p>{{ d.members.total }} utilisateur(s), hors admins.</p>
          <p>{{ d.members.without_interaction }} n'ont encore aucune interaction : ils reçoivent les contenus populaires.</p>
          <a class="go" routerLink="/admin/users">Gérer les utilisateurs →</a>
        </section>
      </div>
    }
  `,
  styles: [
    `
      h1 { font-size: clamp(38px, 10vw, 56px); }
      h2 { font-size: 26px; }
      .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; margin-bottom: 16px; }
      .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
      .tight { margin: 0; }
      .small { font-size: 12px; line-height: 1.4; }
      .strong { font-weight: 600; }
      .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; margin-bottom: 16px; }
      .kpi { padding: 18px; display: flex; flex-direction: column; gap: 4px; font-size: 14px; }
      .kpi strong { font: 700 42px/1 'Barlow Condensed', sans-serif; }
      .box { padding: 22px; display: flex; flex-direction: column; gap: 12px; margin-bottom: 16px; min-width: 0; }
      .box p { margin: 0; line-height: 1.5; font-size: 14px; }
      .bar-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
      .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
      .three { grid-template-columns: repeat(3, 1fr); }
      .line { display: grid; grid-template-columns: 110px 1fr auto; align-items: center; gap: 12px; font-size: 14px; min-height: 28px; }
      .line.wide { grid-template-columns: 130px 1fr 110px; }
      .line b { text-align: right; min-width: 44px; font-variant-numeric: tabular-nums; }
      .track { display: block; }
      .bar { display: block; height: 12px; border-radius: 0 4px 4px 0; background: var(--accent-text); min-width: 2px; }
      details summary { cursor: pointer; font-size: 13px; color: var(--muted); min-height: 32px; }
      .scroll { overflow-x: auto; }
      .days { max-height: 280px; overflow-y: auto; }
      table { width: 100%; border-collapse: collapse; font-size: 14px; }
      th { text-align: left; font: 600 12px Inter, sans-serif; color: var(--muted); padding: 8px; white-space: nowrap; }
      td { padding: 10px 8px; border-top: 1px solid var(--line); }
      td a:hover { color: var(--accent-text); }
      th.num, .num { text-align: right; font-variant-numeric: tabular-nums; }
      .go { margin-top: auto; color: var(--accent-text); font-weight: 600; font-size: 14px; }
      .go:hover { text-decoration: underline; }
      @media (max-width: 1000px) { .cols, .three { grid-template-columns: minmax(0, 1fr); gap: 0; } }
      @media (max-width: 500px) { .line.wide { grid-template-columns: 100px 1fr 92px; } }
    `,
  ],
})
export class AdminDashboard {
  private api = inject(DashboardApi);
  private settings = inject(AdminSettings);
  private requestId = 0;

  readonly periods = [7, 30, 90];
  readonly typeLabel = typeLabel;

  days = signal(30);
  metric = signal<'interactions' | 'users'>('interactions');
  data = signal<DashboardData | null>(null);
  loading = signal(false);
  error = signal('');

  series = computed(() => (this.data()?.daily ?? []).map((d) => ({ day: d.day, value: d[this.metric()] })));

  kpis = computed(() => {
    const k = this.data()?.kpis;
    if (!k) return [];
    const int = (v: number) => v.toLocaleString('fr-FR');
    return [
      { label: 'Utilisateurs actifs', value: int(k.active_users.value ?? 0), change: this.change(k.active_users) },
      { label: 'Interactions', value: int(k.interactions.value ?? 0), change: this.change(k.interactions) },
      { label: 'Temps de lecture', value: this.time(k.watch_seconds.value ?? 0), change: this.change(k.watch_seconds) },
      { label: 'Nouveaux comptes', value: int(k.signups.value ?? 0), change: this.change(k.signups) },
      {
        label: 'Note moyenne', value: k.avg_rating.value === null ? '—' : `${k.avg_rating.value.toLocaleString('fr-FR')} / 5`,
        change: k.avg_rating.value === null ? 'Aucune note sur la période'
          : k.avg_rating.previous === null ? 'Aucune note avant' : `${k.avg_rating.previous.toLocaleString('fr-FR')} avant`,
      },
    ];
  });

  steps = computed(() => {
    const v = this.data()?.videos;
    if (!v?.opened) return [];
    return [
      { label: 'Ouvertes', n: v.opened }, { label: 'Vues à moitié', n: v.viewed }, { label: 'Terminées', n: v.completed },
    ].map((s) => ({ ...s, pct: Math.round((100 * s.n) / v.opened) }));
  });

  constructor() {
    this.settings.load();
    effect(() => {
      const source = this.settings.dataSource();
      const days = this.days();
      if (source) untracked(() => this.load(source, days));
    });
  }

  /** Ecart avec la periode precedente ; en dessous de 10, un pourcentage serait trompeur. */
  private change(k: Kpi): string {
    const now = k.value ?? 0, before = k.previous ?? 0;
    if (now === before) return 'Stable';
    if (before < 10) return `${now > before ? '+' : '−'}${this.isTime(k) ? this.time(Math.abs(now - before)) : Math.abs(now - before)} par rapport à avant`;
    const pct = Math.round((100 * (now - before)) / before);
    return pct === 0 ? 'Stable' : `${pct > 0 ? '+' : '−'}${Math.abs(pct)} % par rapport à avant`;
  }

  private isTime(k: Kpi): boolean {
    return k === this.data()?.kpis.watch_seconds;
  }

  private time(sec: number): string {
    if (sec < 60) return `${sec} s`;
    const m = Math.round(sec / 60);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
  }

  private load(source: DataSource, days: number): void {
    const id = ++this.requestId;
    this.loading.set(true);
    this.error.set('');
    this.api.get(source, days).subscribe({
      next: (d) => {
        if (id !== this.requestId) return;
        this.data.set(d);
        this.loading.set(false);
      },
      error: (e) => {
        if (id !== this.requestId) return;
        this.data.set(null);
        this.loading.set(false);
        this.error.set(errorText(e));
      },
    });
  }
}