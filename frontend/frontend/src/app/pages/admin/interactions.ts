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
  click: 'Clic', view: 'Vue', complete: 'Terminé', favorite: 'Favori', rating: 'Note',
};

@Component({
  selector: 'app-admin-interactions',
  imports: [DatePipe, RouterLink, DataSourceSwitch],
  template: `
    <span class="eyebrow">ADMINISTRATION</span>
    <div class="head">
      <h1>Interactions</h1>
      <app-data-source />
    </div>

    @if (overview(); as o) {
      <div class="kpis">
        <div class="panel kpi"><span>Utilisateurs</span><strong>{{ o.users }}</strong></div>
        <div class="panel kpi"><span>Interactions</span><strong>{{ o.interactions }}</strong></div>
        <div class="panel kpi"><span>Événements de lecture</span><strong>{{ o.events }}</strong></div>
        <div class="panel kpi"><span>Favoris</span><strong>{{ o.favorites }}</strong></div>
        <div class="panel kpi"><span>Temps regardé</span><strong>{{ watched() }}</strong></div>
      </div>
      <div class="breakdown">
        @for (e of entries(o.events_by_type); track e[0]) {
          <span class="chip tag">{{ eventLabel(e[0]) }} · {{ e[1] }}</span>
        }
        @for (e of entries(o.interactions_by_type); track e[0]) {
          <span class="chip tag alt">{{ interactionLabel(e[0]) }} · {{ e[1] }}</span>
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
      @if (!rows().length) { <p class="muted empty">Aucune donnée pour ces filtres.</p> }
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
      h1 { font-size: 56px; }
      .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 14px; }
      .kpi { padding: 16px 18px; display: flex; flex-direction: column; gap: 4px; }
      .kpi span { color: var(--muted); font: 500 13px Inter, sans-serif; }
      .kpi strong { font: 700 40px 'Barlow Condensed', sans-serif; }
      .breakdown { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 24px; }
      .tag { min-height: 30px; padding: 0 12px; cursor: default; font-size: 13px; }
      .tag.alt { border-color: var(--accent-text); }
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
    this.api.overview().subscribe({ next: (o) => this.overview.set(o) });
    this.api.topContents(10).subscribe({ next: (t) => this.top.set(t) });
    this.page.set(1);
    this.loadTable();
  }

  private loadTable(): void {
    const query = { page: this.page(), page_size: this.pageSize(), content_id: this.contentId() };
    if (this.tab() === 'events') {
      this.api.eventRows({ ...query, event_type: this.type() }).subscribe({
        next: (d) => { this.eventData.set(d); this.total.set(d.total); },
      });
    } else {
      this.api.interactionRows({ ...query, type: this.type() }).subscribe({
        next: (d) => { this.interactionData.set(d); this.total.set(d.total); },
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