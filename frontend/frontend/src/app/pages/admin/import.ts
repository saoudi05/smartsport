import { Component, computed, effect, inject, signal, untracked } from '@angular/core';

import { AdminSettings } from '../../core/admin-settings';
import { Api } from '../../core/api';
import { ExportSummary } from '../../core/models';
import { DataSourceSwitch } from '../../shared/data-source-switch';
import { downloadBlob } from '../../shared/download';

type Preset = 'today' | '7' | '15' | '30' | 'all' | 'custom';

const DAY = 24 * 3600 * 1000;
const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};
const toInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

@Component({
  selector: 'app-admin-import',
  imports: [DataSourceSwitch],
  template: `
    <span class="eyebrow">ADMINISTRATION</span>
    <h1>Interactions en JSON</h1>
    <p class="muted lead">
      Récupère dans un fichier JSON les interactions faites par tes utilisateurs (clics, vues, favoris, notes,
      « Mes goûts ») et leurs événements de lecture (play, pause, avance, recul…), pour la période de ton choix.
    </p>

    <div class="panel box">
      <h2>1. Période</h2>
      <div class="presets" role="radiogroup" aria-label="Période">
        @for (p of presets; track p.v) {
          <button class="chip" role="radio" [attr.aria-checked]="preset() === p.v" [class.on]="preset() === p.v" (click)="choose(p.v)">{{ p.l }}</button>
        }
      </div>
      @if (preset() === 'custom') {
        <div class="dates">
          <label for="from">Du
            <input id="from" class="input" type="date" [value]="from()" [max]="to()" (change)="setFrom($any($event.target).value)" />
          </label>
          <label for="to">Au (inclus)
            <input id="to" class="input" type="date" [value]="to()" [min]="from()" (change)="setTo($any($event.target).value)" />
          </label>
        </div>
      }
      <p class="muted range">{{ rangeText() }}</p>
    </div>

    <div class="panel box">
      <h2>2. Utilisateurs</h2>
      <app-data-source />
    </div>

    <div class="panel box">
      <h2>3. Fichier</h2>
      @if (summary(); as s) {
        <div class="counts" role="status">
          <div><strong>{{ s.users }}</strong><span>utilisateur(s)</span></div>
          <div><strong>{{ s.interactions }}</strong><span>interaction(s)</span></div>
          <div><strong>{{ withEvents() ? s.events : 0 }}</strong><span>événement(s) de lecture</span></div>
        </div>
        @if (s.interactions >= s.max_rows || s.events >= s.max_rows) {
          <p class="warn">Le fichier est limité à {{ s.max_rows }} lignes par catégorie : choisis une période plus courte.</p>
        }
      } @else if (summaryLoading()) {
        <p class="muted">Calcul…</p>
      }
      <label class="check" for="ev">
        <input id="ev" type="checkbox" [checked]="withEvents()" (change)="withEvents.set($any($event.target).checked)" />
        Inclure les événements de lecture (play, pause, avance, recul…)
      </label>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      <button class="btn" [disabled]="exporting() || !hasData()" (click)="exportJson()">
        {{ exporting() ? 'Export…' : 'Télécharger le fichier JSON' }}
      </button>
      @if (summary() && !hasData()) { <p class="muted">Aucune interaction sur cette période.</p> }
    </div>
  `,
  styles: [
    `
      h1 { font-size: 56px; }
      .lead { max-width: 720px; line-height: 1.5; }
      .box { padding: 22px; margin-top: 18px; display: flex; flex-direction: column; gap: 14px; align-items: flex-start; }
      .box h2 { font-size: 28px; }
      .presets { display: flex; flex-wrap: wrap; gap: 8px; }
      .dates { display: flex; gap: 16px; flex-wrap: wrap; }
      .dates label { display: flex; flex-direction: column; gap: 6px; color: var(--muted); font: 500 13px Inter, sans-serif; }
      .range { margin: 0; font-size: 13px; }
      .counts { display: flex; gap: 14px; flex-wrap: wrap; }
      .counts div { background: var(--surface-2); border-radius: 12px; padding: 12px 18px; display: flex; flex-direction: column; min-width: 150px; }
      .counts strong { font: 700 40px/1 'Barlow Condensed', sans-serif; }
      .counts span { color: var(--muted); font-size: 13px; }
      .check { display: flex; gap: 10px; align-items: center; font-size: 14px; cursor: pointer; }
      .check input { width: 18px; height: 18px; accent-color: var(--accent-text); }
      .warn { background: var(--surface-2); border-left: 4px solid var(--accent); padding: 10px 14px; border-radius: 8px; margin: 0; }
    `,
  ],
})
export class AdminImport {
  private api = inject(Api);
  private settings = inject(AdminSettings);

  readonly presets: { v: Preset; l: string }[] = [
    { v: 'today', l: "Aujourd'hui" },
    { v: '7', l: '7 derniers jours' },
    { v: '15', l: '15 derniers jours' },
    { v: '30', l: '30 derniers jours' },
    { v: 'all', l: 'Tout' },
    { v: 'custom', l: 'Dates précises' },
  ];

  preset = signal<Preset>('7');
  from = signal(toInput(new Date(Date.now() - 6 * DAY)));
  to = signal(toInput(new Date()));
  withEvents = signal(true);
  summary = signal<ExportSummary | null>(null);
  summaryLoading = signal(false);
  exporting = signal(false);
  error = signal('');
  private requestId = 0;

  /** Bornes envoyees au serveur (ISO UTC) : since inclus, until exclu. */
  range = computed<{ since: string | null; until: string | null }>(() => {
    const today = startOfToday();
    switch (this.preset()) {
      case 'today': return { since: today.toISOString(), until: null };
      case '7': return { since: new Date(today.getTime() - 6 * DAY).toISOString(), until: null };
      case '15': return { since: new Date(today.getTime() - 14 * DAY).toISOString(), until: null };
      case '30': return { since: new Date(today.getTime() - 29 * DAY).toISOString(), until: null };
      case 'custom': {
        const a = new Date(`${this.from()}T00:00:00`);
        const b = new Date(`${this.to()}T00:00:00`);
        return {
          since: isNaN(a.getTime()) ? null : a.toISOString(),
          until: isNaN(b.getTime()) ? null : new Date(b.getTime() + DAY).toISOString(),
        };
      }
      default: return { since: null, until: null };
    }
  });

  rangeText = computed(() => {
    const fmt = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
    const { since, until } = this.range();
    if (!since && !until) return 'Toutes les interactions, sans limite de date.';
    if (this.preset() === 'today') return `Depuis ce matin (${fmt(since!)}).`;
    if (since && until) return `Du ${fmt(since)} au ${fmt(new Date(new Date(until).getTime() - DAY).toISOString())} inclus.`;
    return `Du ${fmt(since!)} à maintenant.`;
  });

  hasData = computed(() => {
    const s = this.summary();
    return !!s && (s.interactions > 0 || (this.withEvents() && s.events > 0));
  });

  constructor() {
    this.settings.load();
    effect(() => {
      const data = this.settings.dataSource();
      const { since, until } = this.range();
      if (data) untracked(() => this.refresh(data, since, until));
    });
  }

  choose(p: Preset): void {
    this.preset.set(p);
  }
  setFrom(v: string): void {
    if (v) this.from.set(v);
  }
  setTo(v: string): void {
    if (v) this.to.set(v);
  }

  exportJson(): void {
    const { since, until } = this.range();
    this.exporting.set(true);
    this.error.set('');
    this.api.exportInteractions(this.settings.dataSource(), this.withEvents(), since, until).subscribe({
      next: (blob) => {
        downloadBlob(blob, `smartsport-interactions-${toInput(new Date())}.json`);
        this.exporting.set(false);
      },
      error: (e) => {
        this.exporting.set(false);
        this.error.set(`L'export a échoué (HTTP ${e?.status || 'réseau'}).`);
      },
    });
  }

  private refresh(data: NonNullable<ReturnType<AdminSettings['dataSource']>>, since: string | null, until: string | null): void {
    const id = ++this.requestId;
    this.summaryLoading.set(true);
    this.error.set('');
    this.api.exportSummary(data, since, until).subscribe({
      next: (s) => {
        if (id !== this.requestId) return;
        this.summary.set(s);
        this.summaryLoading.set(false);
      },
      error: (e) => {
        if (id !== this.requestId) return;
        this.summary.set(null);
        this.summaryLoading.set(false);
        this.error.set(`Impossible de compter les interactions (HTTP ${e?.status || 'réseau'}).`);
      },
    });
  }
}