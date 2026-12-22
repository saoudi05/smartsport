import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { Api } from '../core/api';
import { CalibrationAnswer, Content } from '../core/models';
import { durationLabel, levelLabel, sportColor, typeLabel } from '../shared/format';

@Component({
  selector: 'app-calibration',
  template: `
    <span class="eyebrow">TES GOÛTS</span>
    <h1>Dis-nous ce que tu aimes</h1>
    <p class="muted intro">
      Réponds à quelques contenus pour que les recommandations soient pertinentes dès le début.
      Tu peux passer cette étape et la refaire quand tu veux.
    </p>

    @if (loading()) {
      <p class="muted">Chargement…</p>
    } @else if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    } @else if (!items().length) {
      <p class="muted">Rien à calibrer pour le moment : tu as déjà interagi avec tout le catalogue.</p>
      <button class="btn" (click)="finish()">Continuer</button>
    } @else {
      <div class="progress" aria-live="polite">
        <div class="bar"><span [style.width.%]="(answered() / items().length) * 100"></span></div>
        <span class="muted">{{ answered() }} / {{ items().length }} réponses</span>
      </div>

      <div class="grid">
        @for (c of items(); track c.id) {
          <article class="card" [class.done]="answers()[c.id]">
            <div class="thumb" [style.background]="color(c)">
              @if (c.thumbnail_url) {
                <img [src]="c.thumbnail_url" [alt]="c.title" loading="lazy" />
              } @else {
                <span class="initial">{{ c.sport[0] }}</span>
              }
              <span class="badge">{{ type(c) }}@if (dur(c)) { · {{ dur(c) }} }</span>
            </div>
            <div class="body">
              <small>{{ c.sport }} · {{ level(c) }}</small>
              <h3>{{ c.title }}</h3>
              <div class="choices" role="group" [attr.aria-label]="'Ton avis sur ' + c.title">
                @for (o of options; track o.v) {
                  <button class="chip" [class.on]="answers()[c.id] === o.v" [attr.aria-pressed]="answers()[c.id] === o.v" (click)="answer(c.id, o.v)">{{ o.l }}</button>
                }
              </div>
            </div>
          </article>
        }
      </div>

      <div class="actions">
        <button class="btn ghost" (click)="skip()">Passer</button>
        <button class="btn" [disabled]="!answered() || saving()" (click)="save()">
          {{ saving() ? 'Enregistrement…' : 'Valider mes réponses' }}
        </button>
      </div>
    }
  `,
  styles: [
    `
      h1 { font-size: 56px; margin: 4px 0 8px; }
      .intro { max-width: 640px; margin: 0 0 20px; }
      .progress { display: flex; align-items: center; gap: 14px; margin-bottom: 20px; }
      .bar { flex: 1; max-width: 360px; height: 8px; background: var(--surface-2); border-radius: 99px; overflow: hidden; }
      .bar span { display: block; height: 100%; background: var(--accent); transition: width .2s; }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 18px; }
      .card { background: var(--surface); border: 1px solid var(--line); border-radius: 16px; overflow: hidden; box-shadow: var(--shadow); }
      .card.done { border-color: var(--accent-text); }
      .thumb { position: relative; height: 130px; display: flex; align-items: center; justify-content: center; overflow: hidden; }
      .thumb img { width: 100%; height: 100%; object-fit: cover; }
      .initial { font: 700 56px 'Barlow Condensed', sans-serif; color: #0B1020; opacity: .8; }
      .badge { position: absolute; left: 10px; bottom: 10px; background: rgba(11, 16, 32, .85); color: #fff; border-radius: 8px; padding: 4px 8px; font: 600 12px Inter, sans-serif; }
      .body { padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 8px; }
      small { color: var(--muted); font: 600 11px Inter, sans-serif; letter-spacing: .08em; text-transform: uppercase; }
      h3 { font-size: 22px; line-height: 1.1; margin: 0; }
      .choices { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 4px; }
      .actions { display: flex; justify-content: flex-end; gap: 12px; margin-top: 28px; }
    `,
  ],
})
export class Calibration {
  private api = inject(Api);
  private router = inject(Router);

  readonly options: { v: CalibrationAnswer; l: string }[] = [
    { v: 'like', l: "J'aime" },
    { v: 'meh', l: 'Bof' },
    { v: 'dislike', l: 'Pas pour moi' },
  ];

  items = signal<Content[]>([]);
  answers = signal<Record<number, CalibrationAnswer>>({});
  loading = signal(true);
  saving = signal(false);
  error = signal('');
  answered = computed(() => Object.keys(this.answers()).length);

  constructor() {
    this.api.calibration(10).subscribe({
      next: (r) => { this.items.set(r.items); this.loading.set(false); },
      error: () => { this.error.set('Impossible de charger les contenus.'); this.loading.set(false); },
    });
  }

  color = (c: Content) => sportColor(c.sport);
  type = (c: Content) => typeLabel(c.type);
  level = (c: Content) => levelLabel(c.level);
  dur = (c: Content) => durationLabel(c.duration_sec);

  answer(id: number, value: CalibrationAnswer): void {
    this.answers.update((a) => ({ ...a, [id]: value }));
  }

  save(): void {
    const body = Object.entries(this.answers()).map(([id, answer]) => ({ content_id: Number(id), answer }));
    this.saving.set(true);
    this.api.saveCalibration(body).subscribe({
      next: () => this.finish(),
      error: () => { this.saving.set(false); this.error.set("L'enregistrement a échoué, réessaie."); },
    });
  }

  skip(): void { this.finish(); }
  finish(): void { this.router.navigateByUrl('/'); }
}