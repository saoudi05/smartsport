import { Component, computed, input, signal } from '@angular/core';

export interface DayValue {
  day: string;      // AAAA-MM-JJ
  value: number;
}

const W = 720;
const H = 200;
const LEFT = 40;
const BOTTOM = 24;
const TOP = 10;

/** Graphique en colonnes, une par jour, avec la valeur du jour survole au-dessus. */
@Component({
  selector: 'app-day-chart',
  template: `
    <p class="read" aria-live="polite">
      @if (current(); as c) { <strong>{{ c.value }}</strong> {{ unit() }} · {{ long(c.day) }} }
      @else { <span class="muted">Passe sur une colonne pour voir le détail d'un jour.</span> }
    </p>
    <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" role="img" [attr.aria-label]="summary()" (mouseleave)="hover.set(null)">
      @for (t of ticks(); track t.value) {
        <line [attr.x1]="LEFT" [attr.x2]="W" [attr.y1]="t.y" [attr.y2]="t.y" />
        <text [attr.x]="LEFT - 8" [attr.y]="t.y + 4" text-anchor="end">{{ t.value }}</text>
      }
      @for (b of bars(); track b.day; let i = $index) {
        <path [attr.d]="b.path" [class.dim]="hover() !== null && hover() !== i" />
        @if (b.label) { <text [attr.x]="b.cx" [attr.y]="H - 6" [attr.text-anchor]="b.anchor">{{ b.label }}</text> }
        <rect class="hit" [attr.x]="b.x0" [attr.y]="0" [attr.width]="b.step" [attr.height]="H" (mouseenter)="hover.set(i)" (click)="hover.set(i)" />
      }
    </svg>
  `,
  styles: [
    `
      :host { display: block; }
      svg { width: 100%; height: auto; display: block; }
      line { stroke: var(--line); stroke-width: 1; }
      text { fill: var(--muted); font: 500 11px Inter, sans-serif; }
      path { fill: var(--accent-text); }
      path.dim { opacity: .4; }
      .hit { fill: transparent; }
      .read { margin: 0 0 8px; min-height: 24px; font-size: 14px; }
      .read strong { font: 700 20px 'Barlow Condensed', sans-serif; }
    `,
  ],
})
export class DayChart {
  data = input.required<DayValue[]>();
  unit = input.required<string>();

  readonly W = W;
  readonly H = H;
  readonly LEFT = LEFT;
  hover = signal<number | null>(null);

  current = computed(() => {
    const i = this.hover();
    return i === null ? null : this.data()[i] ?? null;
  });

  /** Graduation haute "ronde" : 1, 2 ou 5 fois une puissance de 10, sur 4 intervalles au plus. */
  private scale = computed(() => {
    const max = Math.max(1, ...this.data().map((d) => d.value));
    const power = Math.pow(10, Math.floor(Math.log10(max / 4 || 1)));
    const step = Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s * 4 >= max) ?? max);
    return { step, top: Math.ceil(max / step) * step };
  });

  private y(value: number): number {
    return H - BOTTOM - (value / this.scale().top) * (H - BOTTOM - TOP);
  }

  ticks = computed(() => {
    const { step, top } = this.scale();
    return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => ({ value: i * step, y: this.y(i * step) }));
  });

  bars = computed(() => {
    const data = this.data();
    const step = (W - LEFT) / Math.max(1, data.length);
    const width = Math.min(28, Math.max(2, step - 2));
    const every = Math.ceil(data.length / 7);
    const base = H - BOTTOM;
    return data.map((d, i) => {
      const x0 = LEFT + i * step;
      const x = x0 + (step - width) / 2;
      const top = this.y(d.value);
      const r = Math.min(4, width / 2, base - top);
      const last = data.length - 1 - i;
      return {
        day: d.day, x0, step, cx: last === 0 ? W : x0 + step / 2, anchor: last === 0 ? 'end' : 'middle',
        path: d.value ? `M${x} ${base}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + width - r}Q${x + width} ${top} ${x + width} ${top + r}V${base}Z` : '',
        label: last % every === 0 ? this.short(d.day) : '',
      };
    });
  });

  summary = computed(() => {
    const data = this.data();
    const best = data.reduce((a, b) => (b.value > a.value ? b : a), data[0]);
    return best?.value ? `${this.unit()} par jour ; maximum ${best.value} le ${this.long(best.day)}` : `${this.unit()} par jour : aucune donnée`;
  });

  private date(day: string): Date {
    return new Date(`${day}T00:00:00`);
  }
  private short(day: string): string {
    return this.date(day).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
  }
  long(day: string): string {
    return this.date(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  }
}