import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AdminSettings } from '../../core/admin-settings';
import { DataSource } from '../../core/models';
import { Segment, Segmentation, SegmentsApi } from '../../core/segments';
import { DataSourceSwitch } from '../../shared/data-source-switch';
import { levelLabel } from '../../shared/format';

const W = 640;
const H = 380;
const PAD = 24;

@Component({
  selector: 'app-admin-segments',
  imports: [RouterLink, DataSourceSwitch],
  template: `
    <span class="eyebrow">ADMINISTRATION</span>
    <div class="head">
      <h1>Segments</h1>
      <app-data-source />
    </div>
    <p class="muted intro">
      K-Means regroupe les utilisateurs qui se ressemblent : mêmes sports, même niveau, même activité.
      Le moteur « K-Means : populaires dans ton segment » utilise ces groupes pour recommander.
    </p>

    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

    @if (data(); as d) {
      @if (!d.ready) {
        <div class="panel box">
          <h2>Pas encore assez d'utilisateurs</h2>
          <p>
            {{ d.users_segmented }} utilisateur(s) ont touché au moins {{ d.min_items }} contenus.
            Il en faut {{ d.min_users }} pour former des groupes.
          </p>
          <p class="muted">
            Fais tester l'application par d'autres personnes, ou choisis « Synthétiques » ou « Les deux »
            pour voir comment la segmentation fonctionne.
          </p>
        </div>
      } @else {
        <div class="row" role="radiogroup" aria-label="Nombre de segments">
          <span class="muted">Nombre de segments</span>
          <button class="chip" role="radio" [attr.aria-checked]="k() === null" [class.on]="k() === null" (click)="k.set(null)">Auto ({{ d.k_auto }})</button>
          @for (s of d.silhouettes; track s.k) {
            <button class="chip" role="radio" [attr.aria-checked]="k() === s.k" [class.on]="k() === s.k" (click)="k.set(s.k)">{{ s.k }}</button>
          }
          @if (loading()) { <span class="muted" role="status">Calcul…</span> }
        </div>

        <div class="charts">
          <section class="panel box">
            <h2>Carte des utilisateurs</h2>
            <p class="muted small">
              Un point = un utilisateur. En couleur : {{ current()?.name }}.
              Les axes résument toutes les variables en 2 dimensions (ACP, {{ pct(d.explained ?? 0) }} de l'information).
            </p>
            <svg class="map" [attr.viewBox]="viewBox" role="img" [attr.aria-label]="'Carte des utilisateurs, segment ' + current()?.name + ' mis en avant'">
              @for (p of dots(); track p.user_id) {
                <circle [attr.cx]="p.cx" [attr.cy]="p.cy" r="5" [class.on]="p.on" (click)="selected.set(p.segment)">
                  <title>Utilisateur n° {{ p.user_id }} · {{ p.name }}</title>
                </circle>
              }
            </svg>
          </section>

          <section class="panel box">
            <h2>Choix de k</h2>
            <p class="muted small">Score de silhouette : plus il est haut, mieux les groupes sont séparés.</p>
            <table class="sil">
              <thead><tr><th>k</th><th>Silhouette</th><th></th></tr></thead>
              <tbody>
                @for (s of d.silhouettes; track s.k) {
                  <tr [class.on]="s.k === d.k">
                    <td>{{ s.k }}</td>
                    <td class="track"><span class="bar" [style.width.%]="width(s.score)"></span></td>
                    <td class="num">{{ s.score.toFixed(2) }}</td>
                  </tr>
                }
              </tbody>
            </table>
            <p class="small">{{ verdict(d.silhouette ?? 0) }}</p>
          </section>
        </div>

        <div class="cards">
          @for (s of d.segments; track s.id) {
            <button class="panel seg" [class.on]="s.id === selected()" [attr.aria-pressed]="s.id === selected()" (click)="selected.set(s.id)">
              <span class="muted small">Segment {{ s.id }}</span>
              <strong>{{ s.name }}</strong>
              <span>{{ s.size }} utilisateurs · {{ pct(s.share) }}</span>
            </button>
          }
        </div>

        @if (current(); as s) {
          <section class="panel box detail">
            <h2>{{ s.name }}</h2>
            <div class="cols">
              <div>
                <h3>Sports</h3>
                @for (x of sorted(s.sports); track x.key) {
                  <div class="line"><span>{{ x.key }}</span><span class="track"><span class="bar" [style.width.%]="x.v * 100"></span></span><b>{{ pct(x.v) }}</b></div>
                }
              </div>
              <div>
                <h3>Niveaux</h3>
                @for (x of sorted(s.levels); track x.key) {
                  <div class="line"><span>{{ level(x.key) }}</span><span class="track"><span class="bar" [style.width.%]="x.v * 100"></span></span><b>{{ pct(x.v) }}</b></div>
                }
                <h3>Activité</h3>
                <p>{{ s.avg_items }} contenus consultés en moyenne par utilisateur, avec un intérêt moyen de {{ pct(s.avg_intensity) }}.</p>
              </div>
            </div>
            <h3>Contenus typiques de ce segment</h3>
            @if (s.top_contents.length) {
              <div class="scroll">
                <table>
                  <thead><tr><th>Contenu</th><th class="num">Dans le segment</th><th class="num">Tous les utilisateurs</th></tr></thead>
                  <tbody>
                    @for (c of s.top_contents; track c.content_id) {
                      <tr>
                        <td><a [routerLink]="['/content', c.content_id]">{{ c.title }}</a></td>
                        <td class="num">{{ pct(c.reach) }}</td>
                        <td class="num">{{ pct(c.overall) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <p class="muted">Aucun contenu ne distingue ce segment des autres.</p>
            }
          </section>
        }

        <p class="muted small">
          {{ d.users_segmented }} utilisateur(s) segmenté(s) sur {{ d.users_total }}.
          @if (d.users_segmented < d.users_total) { Les autres ont touché moins de {{ d.min_items }} contenus. }
          @if (d.users_segmented < 30) { Avec moins de 30 utilisateurs, les groupes peuvent changer beaucoup d'un jour à l'autre. }
        </p>
      }
    } @else if (loading()) {
      <p class="muted">Calcul…</p>
    }
  `,
  styles: [
    `
      .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; margin-bottom: 12px; }
      h1 { font-size: 56px; }
      h2 { font-size: 28px; }
      h3 { font-size: 20px; margin: 0 0 8px; }
      .intro { max-width: 720px; margin: 0 0 20px; line-height: 1.5; }
      .small { font-size: 13px; line-height: 1.45; margin: 0; }
      .box { padding: 22px; display: flex; flex-direction: column; gap: 12px; }
      .box p { margin: 0; }
      .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 18px; }
      .charts { display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(260px, 1fr); gap: 16px; align-items: start; }
      .map { width: 100%; height: auto; display: block; background: var(--surface-2); border-radius: 12px; }
      .map circle { fill: var(--muted); fill-opacity: .35; stroke: var(--surface-2); stroke-width: 1.5; cursor: pointer; }
      .map circle.on { fill: var(--accent-text); fill-opacity: 1; }
      .map circle:hover { stroke: var(--text); }
      table { width: 100%; border-collapse: collapse; font-size: 14px; }
      th { text-align: left; font: 600 12px Inter, sans-serif; color: var(--muted); padding: 8px; }
      td { padding: 8px; border-top: 1px solid var(--line); }
      td a:hover { color: var(--accent-text); }
      .num { text-align: right; font-variant-numeric: tabular-nums; }
      .sil td.track { width: 70%; }
      .track { display: block; }
      td.track { display: table-cell; }
      .bar { display: block; height: 12px; border-radius: 0 4px 4px 0; background: var(--muted); opacity: .55; min-width: 2px; }
      .sil tr.on .bar, .line .bar { background: var(--accent-text); opacity: 1; }
      .sil tr.on td { font-weight: 700; }
      .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px; margin: 16px 0; }
      .seg { display: flex; flex-direction: column; gap: 4px; text-align: left; padding: 16px; color: inherit; font: 400 14px Inter, sans-serif; cursor: pointer; }
      .seg strong { font: 700 24px/1.1 'Barlow Condensed', sans-serif; }
      .seg:hover { border-color: var(--accent-text); }
      .seg.on { border-color: var(--accent-text); box-shadow: inset 0 0 0 1px var(--accent-text); }
      .detail { margin-bottom: 16px; }
      .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; }
      .line { display: grid; grid-template-columns: 110px 1fr 48px; align-items: center; gap: 10px; font-size: 14px; min-height: 28px; }
      .line b { text-align: right; font-variant-numeric: tabular-nums; }
      .cols h3:not(:first-child) { margin-top: 16px; }
      .scroll { overflow-x: auto; }
      @media (max-width: 1000px) { .charts, .cols { grid-template-columns: minmax(0, 1fr); } }
    `,
  ],
})
export class AdminSegments {
  private api = inject(SegmentsApi);
  private settings = inject(AdminSettings);
  private requestId = 0;

  readonly viewBox = `0 0 ${W} ${H}`;
  readonly level = levelLabel;

  k = signal<number | null>(null);            // null = choix automatique
  data = signal<Segmentation | null>(null);
  selected = signal(1);
  loading = signal(false);
  error = signal('');

  current = computed<Segment | null>(() => {
    const list = this.data()?.segments ?? [];
    return list.find((s) => s.id === this.selected()) ?? list[0] ?? null;
  });

  /** Points ramenes a la taille du dessin ; le segment choisi est dessine en dernier, donc au-dessus. */
  dots = computed(() => {
    const points = this.data()?.points ?? [];
    const names = new Map((this.data()?.segments ?? []).map((s) => [s.id, s.name]));
    const id = this.current()?.id;
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    const minX = Math.min(...xs), minY = Math.min(...ys);
    const spanX = Math.max(...xs) - minX || 1, spanY = Math.max(...ys) - minY || 1;
    return points
      .map((p) => ({
        ...p, on: p.segment === id, name: names.get(p.segment) ?? '',
        cx: PAD + ((p.x - minX) / spanX) * (W - 2 * PAD),
        cy: H - PAD - ((p.y - minY) / spanY) * (H - 2 * PAD),
      }))
      .sort((a, b) => Number(a.on) - Number(b.on));
  });

  constructor() {
    this.settings.load();
    effect(() => {
      const source = this.settings.dataSource();
      const k = this.k();
      if (source) untracked(() => this.load(source, k));
    });
  }

  pct(v: number): string {
    return `${Math.round(v * 100)} %`;
  }

  width(score: number): number {
    const max = Math.max(...(this.data()?.silhouettes ?? []).map((s) => s.score), 0.01);
    return Math.max(0, (score / max) * 100);
  }

  sorted(o: Record<string, number>): { key: string; v: number }[] {
    return Object.entries(o).map(([key, v]) => ({ key, v })).sort((a, b) => b.v - a.v);
  }

  verdict(score: number): string {
    if (score >= 0.5) return 'Groupes nettement séparés.';
    if (score >= 0.25) return 'Groupes visibles, avec des utilisateurs entre deux segments.';
    return 'Groupes peu séparés : à lire comme des tendances, pas comme des catégories nettes.';
  }

  private load(source: DataSource, k: number | null): void {
    const id = ++this.requestId;
    this.loading.set(true);
    this.error.set('');
    this.api.get(source, k).subscribe({
      next: (d) => {
        if (id !== this.requestId) return;
        this.data.set(d);
        this.selected.set(1);
        this.loading.set(false);
      },
      error: (e) => {
        if (id !== this.requestId) return;
        this.data.set(null);
        this.loading.set(false);
        this.error.set(`La segmentation a échoué (HTTP ${e?.status || 'réseau'}).`);
      },
    });
  }
}