import { Component, computed, effect, inject, signal, untracked } from '@angular/core';

import { AdminSettings } from '../../core/admin-settings';
import { Api } from '../../core/api';
import { PassageMap, PassageSegment, TopContent } from '../../core/models';
import { DataSourceSwitch } from '../../shared/data-source-switch';
import { mmss } from '../../shared/format';

type Mode = 'viewers' | 'reviewed' | 'skipped';

@Component({
  selector: 'app-admin-passages',
  imports: [DataSourceSwitch],
  template: `
    <span class="eyebrow">ADMINISTRATION</span>
    <div class="head">
      <h1>Carte des passages</h1>
      <app-data-source />
    </div>
    <p class="muted lead">Expérimente les parcours de lecture : quels passages sont regardés, revus ou sautés.</p>

    <div class="controls">
      <label for="content">Contenu
        <select id="content" class="input" #c (change)="setContent(+c.value)">
          @for (t of contents(); track t.content_id) {
            <option [value]="t.content_id" [selected]="t.content_id === contentId()">{{ t.title }} · {{ t.users }} utilisateur(s)</option>
          }
        </select>
      </label>
      <label for="segment">Segments
        <select id="segment" class="input" #s (change)="setSegment(+s.value)">
          @for (v of segmentSizes; track v) {
            <option [value]="v" [selected]="v === segment()">{{ v }} secondes</option>
          }
        </select>
      </label>
      <div class="modes" role="radiogroup" aria-label="Afficher">
        <span class="muted">Afficher</span>
        @for (m of modes; track m.v) {
          <button class="chip" role="radio" [attr.aria-checked]="mode() === m.v" [class.on]="mode() === m.v" (click)="mode.set(m.v)">{{ m.l }}</button>
        }
      </div>
    </div>

    @if (map(); as m) {
      <div class="stats">
        <div class="panel kpi"><span>Participants</span><strong>{{ m.participants }}</strong></div>
        <div class="panel kpi"><span>Ayant visionné</span><strong>{{ m.viewers_total }}</strong></div>
        <div class="panel kpi"><span>Durée</span><strong>{{ clock(m.duration_sec) }}</strong></div>
      </div>

      @if (m.participants === 0) {
        <p class="panel empty">Aucun événement de lecture pour ce contenu. Regarde la vidéo (play, pause, avance, recul) pour générer des données.</p>
      } @else {
        <div class="panel map" role="group" aria-label="Segments de la vidéo">
          <div class="cells">
            @for (s of m.segments; track s.index) {
              <button class="cell" [style.background]="color(s)" [attr.aria-label]="describe(s)"
                      (mouseenter)="hovered.set(s)" (focus)="hovered.set(s)" (click)="hovered.set(s)">{{ value(s) }}</button>
            }
          </div>
          <div class="legend muted">
            <span>0</span><span class="ramp"></span><span>{{ max() }}</span>
            <span>Segments de {{ m.segment_seconds }} secondes · du début vers la fin · plus intense = plus de participants.</span>
          </div>
          <p class="detail" role="status">
            @if (hovered(); as h) { {{ describe(h) }} } @else { Survole ou sélectionne un segment pour voir le détail. }
          </p>
          <p class="muted small">Un segment peut être sauté, puis regardé. Les catégories peuvent se recouper ; une répétition ne prouve pas une difficulté.</p>
        </div>
      }
    } @else if (!contents().length) {
      <p class="panel empty">Pas encore de contenu avec des interactions.</p>
    }
  `,
  styles: [
    `
      .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
      h1 { font-size: 56px; }
      .lead { max-width: 640px; }
      .controls { display: flex; gap: 14px; align-items: flex-end; flex-wrap: wrap; margin: 18px 0; }
      .controls label { display: flex; flex-direction: column; gap: 6px; color: var(--muted); font: 500 13px Inter, sans-serif; min-width: 200px; }
      .controls label:first-child { flex: 1; min-width: 260px; }
      .modes { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
      .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 14px; margin-bottom: 18px; }
      .kpi { padding: 14px 18px; display: flex; flex-direction: column; gap: 2px; }
      .kpi span { color: var(--muted); font: 500 13px Inter, sans-serif; }
      .kpi strong { font: 700 36px 'Barlow Condensed', sans-serif; }
      .empty { padding: 18px; color: var(--muted); }
      .map { padding: 22px; }
      .cells { display: flex; flex-wrap: wrap; gap: 4px; }
      .cell { width: 36px; height: 36px; border-radius: 8px; border: 1px solid var(--line); color: var(--text); font: 600 11px Inter, sans-serif; cursor: pointer; padding: 0; }
      .cell:hover, .cell:focus-visible { outline: 2px solid var(--accent-text); outline-offset: 1px; }
      .legend { display: flex; align-items: center; gap: 8px; margin-top: 16px; font-size: 12px; flex-wrap: wrap; }
      .ramp { width: 90px; height: 10px; border-radius: 99px; background: linear-gradient(90deg, rgb(var(--heat) / .08), rgb(var(--heat) / 1)); }
      .detail { margin: 14px 0 6px; font-weight: 600; min-height: 24px; }
      .small { font-size: 12px; margin: 0; }
    `,
  ],
})
export class AdminPassages {
  private api = inject(Api);
  readonly settings = inject(AdminSettings);

  readonly segmentSizes = [5, 10, 15, 30];
  readonly modes: { v: Mode; l: string }[] = [
    { v: 'viewers', l: 'Participants ayant visionné' },
    { v: 'reviewed', l: 'Revu' },
    { v: 'skipped', l: 'Sauté' },
  ];

  contents = signal<TopContent[]>([]);
  contentId = signal<number | null>(null);
  segment = signal(10);
  mode = signal<Mode>('viewers');
  map = signal<PassageMap | null>(null);
  hovered = signal<PassageSegment | null>(null);

  max = computed(() => {
    const m = this.map();
    return m ? Math.max(0, ...m.segments.map((s) => s[this.mode()])) : 0;
  });

  constructor() {
    effect(() => {
      const data = this.settings.dataSource();
      if (data) untracked(() => this.loadContents());
    });
  }

  clock(sec: number): string {
    return mmss(sec);
  }

  value(s: PassageSegment): number {
    return s[this.mode()];
  }

  color(s: PassageSegment): string {
    const max = this.max();
    const alpha = max > 0 ? 0.08 + 0.92 * (this.value(s) / max) : 0.05;
    return `rgb(var(--heat) / ${alpha.toFixed(2)})`;
  }

  describe(s: PassageSegment): string {
    return `${mmss(s.start)} → ${mmss(s.end)} : ${s.viewers} ont visionné · ${s.reviewed} ont revu · ${s.skipped} ont sauté.`;
  }

  setContent(id: number): void {
    this.contentId.set(id);
    this.load();
  }

  setSegment(value: number): void {
    this.segment.set(value);
    this.load();
  }

  private loadContents(): void {
    this.api.topContents(50).subscribe({
      next: (list) => {
        this.contents.set(list);
        if (!list.some((t) => t.content_id === this.contentId())) {
          this.contentId.set(list[0]?.content_id ?? null);
        }
        this.load();
      },
    });
  }

  private load(): void {
    const id = this.contentId();
    if (!id) {
      this.map.set(null);
      return;
    }
    this.hovered.set(null);
    this.api.passageMap(id, this.segment()).subscribe({ next: (m) => this.map.set(m), error: () => this.map.set(null) });
  }
}