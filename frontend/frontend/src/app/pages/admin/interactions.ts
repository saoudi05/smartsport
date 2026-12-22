import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AdminSettings } from '../../core/admin-settings';
import { Api } from '../../core/api';
import { EventRow, InteractionRow, Overview, Paged, TopContent } from '../../core/models';
import { DataSourceSwitch } from '../../shared/data-source-switch';
import { mmss } from '../../shared/format';

const EVENT_LABELS: Record<string, string> = {
  play: 'Lecture', playing: 'En lecture', pause: 'Pause', seek: 'Déplacement',
  rate_change: 'Vitesse', heartbeat: 'Passage regardé', waiting: 'Chargement',
  visibility_change: 'Onglet', ended: 'Fin',
};
const INTERACTION_LABELS: Record<string, string> = {
  click: 'Clic', view: 'Vue', complete: 'Terminé', favorite: 'Favori', rating: 'Note', calibration: 'Goûts',
};
const INTERACTION_COLORS: Record<string, string> = {
  click: '#3DA5FF', view: '#A78BFA', complete: '#2EC4B6', favorite: '#FF6B2C', rating: '#FFC857', calibration: '#9CCB10',
};

@Component({
  selector: 'app-admin-interactions',
  imports: [DatePipe, RouterLink, DataSourceSwitch],
  template: `
    <span class="eyebrow">ADMINISTRATION</span>
    <div class="head">
      <h1>Interactions</h1>
      <div class="head-actions">
        <app-data-source />
        <a class="btn ghost" routerLink="/admin/import">
          <svg viewBox="0 0 24 24" aria-hidden="true" class="ico"><path d="M12 3v12M7 10l5 5 5-5M4 21h16" /></svg>
          Exporter en JSON
        </a>
      </div>
    </div>

    @if (overview(); as o) {
      <div class="hero">
        <article class="panel stat">
          <div class="icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.8a3.5 3.5 0 010 6.4M18 14.8c2 .6 3.2 2.3 3.5 5.2" /></svg>
          </div>
          <span class="label">Utilisateurs</span>
          <strong class="big">{{ o.users }}</strong>
          <p class="muted sub">{{ sourceText() }}</p>
        </article>

        <article class="panel stat">
          <div class="icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
          </div>
          <span class="label">Interactions</span>
          <strong class="big">{{ o.interactions }}</strong>
          @if (bars(o.interactions_by_type).length) {
            <div class="stack" role="img" aria-label="Répartition des interactions par type">
              @for (b of bars(o.interactions_by_type); track b.key) {
                <span [style.flex]="b.n" [style.background]="b.color"></span>
              }
            </div>
            <ul class="legend">
              @for (b of bars(o.interactions_by_type); track b.key) {
                <li><i [style.background]="b.color"></i>{{ interactionLabel(b.key) }} <b>{{ b.n }}</b></li>
              }
            </ul>
          } @else {
            <p class="muted sub">Aucune interaction pour cette source de données.</p>
          }
        </article>
      </div>

      <div class="kpis">
        <div class="panel kpi"><span>Événements de lecture</span><strong>{{ o.events }}</strong></div>
        <div class="panel kpi"><span>Favoris</span><strong>{{ o.favorites }}</strong></div>
        <div class="panel kpi"><span>Temps regardé</span><strong>{{ watched() }}</strong></div>
        <div class="panel kpi"><span>Contenus</span><strong>{{ o.contents }}</strong></div>
      </div>
      <div class="breakdown">
        @for (e of entries(o.events_by_type); track e[0]) {
          <span class="chip tag">{{ eventLabel(e[0]) }} · {{ e[1] }}</span>
        }
      </div>
    }

    <div class="tabs" role="tablist">
      <button class="chip" role="tab" [attr.aria-selected]="tab() === 'events'" [class.on]="tab() === 'events'" (click)="setTab('events')">
        Lecture : play, pause, avance, recul…
      </button>
      <button class="chip" role="tab" [attr.aria-selected]="tab() === 'interactions'" [class.on]="tab() === 'interactions'" (click)="setTab('interactions')">
        Clics, vues, favoris, notes
      </button>
    </div>

    <div class="filters">
      <select #t class="input" aria-label="Type" (change)="setType(t.value)">
        <option value="">Tous les types</option>
        @for (x of types(); track x) {
          <option [value]="x" [selected]="type() === x">{{ label(x) }}</option>
        }
      </select>
      <input #c class="input" type="number" min="1" placeholder="ID du contenu" aria-label="ID du contenu" (keyup.enter)="setContent(c.value)" (change)="setContent(c.value)" />
    </div>

    @if (loadError()) {
      <p class="error" role="alert">{{ loadError() }}</p>
    }
    <div class="panel table-wrap">
      <table>
        <thead>
          <tr><th>Date</th><th>Utilisateur</th><th>Type</th><th>Contenu</th><th>Détail</th></tr>
        </thead>
        <tbody>
          @for (r of rows(); track r.id) {
            <tr>
              <td>{{ r.when | date: 'dd/MM HH:mm:ss' }}</td>
              <td>{{ r.user }} @if (r.synthetic) { <span class="synth">synthétique</span> }</td>
              <td><span class="badge">{{ r.label }}</span></td>
              <td><a [routerLink]="['/content', r.contentId]">{{ r.content }}</a></td>
              <td class="muted">{{ r.detail }}</td>
            </tr>
          }
        </tbody>
      </table>
      @if (tableLoading()) { <p class="muted empty">Chargement…</p> }
      @else if (!rows().length) { <p class="muted empty">Aucune donnée pour ces filtres.</p> }
    </div>
    <div class="pager">
      <button class="btn ghost" [disabled]="page() <= 1" (click)="go(-1)">← Précédent</button>
      <span class="muted">Page {{ page() }} / {{ pages() }} · {{ total() }} ligne(s)</span>
      <button class="btn ghost" [disabled]="page() >= pages()" (click)="go(1)">Suivant →</button>
    </div>

    <div class="section-head"><div><span class="eyebrow">PAR CONTENU</span><h2>Contenus les plus actifs</h2></div></div>
    <div class="panel table-wrap">
      <table>
        <thead>
          <tr><th>Contenu</th><th>Utilisateurs</th><th>Vues</th><th>Terminés</th><th>Favoris</th><th>Note</th><th>Temps regardé</th></tr>
        </thead>
        <tbody>
          @for (t of top(); track t.content_id) {
            <tr>
              <td><a [routerLink]="['/content', t.content_id]">{{ t.title }}</a> <span class="muted">· {{ t.sport }}</span></td>
              <td>{{ t.users }}</td><td>{{ t.views }}</td><td>{{ t.completes }}</td><td>{{ t.favorites }}</td>
              <td>{{ t.avg_rating ?? '—' }}</td><td>{{ minutes(t.watch_seconds) }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: [
    `
      .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; margin-bottom: 20px; }
      .head-actions { display: flex; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
      .ico { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
      h1 { font-size: 56px; }
      .hero { display: grid; grid-template-columns: minmax(220px, 1fr) minmax(320px, 2fr); gap: 16px; }
      .stat { position: relative; padding: 24px; display: flex; flex-direction: column; gap: 6px; overflow: hidden; }
      .stat::after { content: ''; position: absolute; right: -40px; top: -40px; width: 140px; height: 140px; border-radius: 50%; background: var(--accent); opacity: .12; }
      .icon { width: 44px; height: 44px; border-radius: 12px; background: var(--accent); color: var(--on-accent); display: flex; align-items: center; justify-content: center; margin-bottom: 8px; }
      .icon svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
      .label { font: 600 12px Inter, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
      .big { font: 700 72px/1 'Barlow Condensed', sans-serif; }
      .sub { margin: 4px 0 0; font-size: 13px; }
      .stack { display: flex; height: 10px; border-radius: 99px; overflow: hidden; gap: 2px; margin-top: 8px; }
      .stack span { min-width: 4px; }
      .legend { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 13px; }
      .legend li { display: inline-flex; align-items: center; gap: 6px; }
      .legend i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
      .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 14px; margin-top: 16px; }
      .kpi { padding: 16px 18px; display: flex; flex-direction: column; gap: 4px; }
      .kpi span { color: var(--muted); font: 500 13px Inter, sans-serif; }
      .kpi strong { font: 700 36px 'Barlow Condensed', sans-serif; }
      .breakdown { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 24px; }
      .tag { min-height: 30px; padding: 0 12px; cursor: default; font-size: 13px; }
      @media (max-width: 800px) { .hero { grid-template-columns: 1fr; } }
      .tabs, .filters { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
      .filters .input { width: auto; min-width: 200px; }
      .table-wrap { overflow-x: auto; }
      table { width: 100%; border-collapse: collapse; font-size: 14px; }
      th { text-align: left; font: 600 11px Inter, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); padding: 14px 16px; }
      td { padding: 12px 16px; border-top: 1px solid var(--line); vertical-align: top; }
      td a { font-weight: 600; }
      td a:hover { color: var(--accent-text); }
      .badge { background: var(--surface-2); border-radius: 8px; padding: 3px 10px; font: 600 12px Inter, sans-serif; white-space: nowrap; }
      .synth { background: var(--surface-2); color: var(--muted); border-radius: 6px; padding: 2px 6px; font-size: 11px; margin-left: 4px; }
      .empty { padding: 16px; margin: 0; }
      .pager { display: flex; justify-content: center; align-items: center; gap: 16px; margin-top: 18px; }
    `,
  ],
})
export class AdminInteractions {
  private api = inject(Api);
  readonly settings = inject(AdminSettings);

  readonly eventTypes = Object.keys(EVENT_LABELS);
  readonly interactionTypes = Object.keys(INTERACTION_LABELS);

  overview = signal<Overview | null>(null);
  loadError = signal('');
  tableLoading = signal(false);
  private requestId = 0;
  top = signal<TopContent[]>([]);
  tab = signal<'events' | 'interactions'>('events');
  type = signal('');
  contentId = signal('');
  page = signal(1);
  total = signal(0);
  pageSize = signal(25);
  eventData = signal<Paged<EventRow> | null>(null);
  interactionData = signal<Paged<InteractionRow> | null>(null);

  types = computed(() => (this.tab() === 'events' ? this.eventTypes : this.interactionTypes));
  pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  watched = computed(() => this.minutes(this.overview()?.watch_seconds ?? 0));

  rows = computed(() => {
    if (this.tab() === 'events') {
      return (this.eventData()?.items ?? []).map((e) => ({
        id: e.id, when: e.occurred_at, user: e.user, synthetic: e.synthetic, label: this.eventLabel(e.event_type),
        contentId: e.content_id, content: e.content, detail: this.describeEvent(e),
      }));
    }
    return (this.interactionData()?.items ?? []).map((i) => ({
      id: i.id, when: i.created_at, user: i.user, synthetic: i.synthetic,
      label: i.type === 'rating' ? `Note ${i.value}★` : this.interactionLabel(i.type),
      contentId: i.content_id, content: i.content,
      detail: i.watch_percent > 0 ? `${i.watch_percent} % regardé` : '',
    }));
  });

  constructor() {
    effect(() => {
      const data = this.settings.dataSource();
      if (data) untracked(() => this.refresh());
    });
  }

  label(type: string): string {
    return this.tab() === 'events' ? this.eventLabel(type) : this.interactionLabel(type);
  }
  eventLabel(t: string): string {
    return EVENT_LABELS[t] ?? t;
  }
  interactionLabel(t: string): string {
    return INTERACTION_LABELS[t] ?? t;
  }
  bars(o: Record<string, number>): { key: string; n: number; color: string }[] {
    return Object.entries(o)
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([key, n]) => ({ key, n, color: INTERACTION_COLORS[key] ?? '#A3AED0' }));
  }
  sourceText(): string {
    switch (this.settings.dataSource()) {
      case 'real': return 'Comptes réels uniquement';
      case 'synthetic': return 'Comptes synthétiques uniquement';
      default: return 'Réels + synthétiques';
    }
  }
  entries(o: Record<string, number>): [string, number][] {
    return Object.entries(o);
  }
  minutes(sec: number): string {
    const m = Math.round(sec / 60);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
  }

  setTab(tab: 'events' | 'interactions'): void {
    this.tab.set(tab);
    this.type.set('');
    this.page.set(1);
    this.loadTable();
  }
  setType(value: string): void {
    this.type.set(value);
    this.page.set(1);
    this.loadTable();
  }
  setContent(value: string): void {
    this.contentId.set(value);
    this.page.set(1);
    this.loadTable();
  }
  go(delta: number): void {
    this.page.update((p) => p + delta);
    this.loadTable();
  }

  private refresh(): void {
    const data = this.settings.dataSource();
    this.api.overview(data).subscribe({ next: (o) => this.overview.set(o), error: () => {} });
    this.api.topContents(10, data).subscribe({ next: (t) => this.top.set(t), error: () => {} });
    this.page.set(1);
    this.loadTable();
  }

  private loadTable(): void {
    const id = ++this.requestId;             // ignore les reponses arrivees en retard
    const tab = this.tab();
    const query = {
      page: this.page(), page_size: this.pageSize(), content_id: this.contentId(),
      data: this.settings.dataSource(),
    };
    this.tableLoading.set(true);
    this.loadError.set('');
    const fail = (e: { status?: number }) => {
      if (id !== this.requestId) return;
      this.tableLoading.set(false);
      this.total.set(0);
      tab === 'events' ? this.eventData.set(null) : this.interactionData.set(null);
      this.loadError.set(`Impossible de charger la liste (HTTP ${e?.status || 'réseau'}). Ouvre F12 > Network pour voir la réponse.`);
    };
    if (tab === 'events') {
      this.api.eventRows({ ...query, event_type: this.type() }).subscribe({
        next: (d) => {
          if (id !== this.requestId) return;
          this.eventData.set(d); this.total.set(d.total); this.tableLoading.set(false);
        },
        error: fail,
      });
    } else {
      this.api.interactionRows({ ...query, type: this.type() }).subscribe({
        next: (d) => {
          if (id !== this.requestId) return;
          this.interactionData.set(d); this.total.set(d.total); this.tableLoading.set(false);
        },
        error: fail,
      });
    }
  }

  private describeEvent(e: EventRow): string {
    const p = e.payload as Record<string, number | string | boolean>;
    switch (e.event_type) {
      case 'seek': {
        const from = Number(p['from_seconds']), to = Number(p['to_seconds']);
        if (p['reason'] === 'resume') return `Reprise à ${mmss(to)}`;
        return to >= from
          ? `Avance : ${mmss(from)} → ${mmss(to)} (+${Math.round(to - from)} s)`
          : `Retour : ${mmss(from)} → ${mmss(to)} (−${Math.round(from - to)} s)`;
      }
      case 'heartbeat':
        return `${mmss(Number(p['from_seconds']))} → ${mmss(Number(p['to_seconds']))} (${Math.round(Number(p['to_seconds']) - Number(p['from_seconds']))} s regardées)`;
      case 'rate_change':
        return `Vitesse ×${p['from_rate']} → ×${p['to_rate']}`;
      case 'visibility_change':
        return p['visible'] ? 'Onglet visible' : 'Onglet masqué';
      default:
        return `à ${mmss(e.position_seconds)}`;
    }
  }
}