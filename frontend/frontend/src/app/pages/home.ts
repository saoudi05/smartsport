import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Content, ContinueItem, Reco } from '../core/models';
import { ContentCard } from '../shared/content-card';
import { SPORTS, mmss, sportColor } from '../shared/format';

@Component({
  selector: 'app-home',
  imports: [RouterLink, ContentCard],
  template: `
    <section class="hero">
      <span class="eyebrow">PRÊT À BOUGER ?</span>
      <h1>{{ firstName() ? 'Salut ' + firstName() + ',' : 'Salut,' }}<br /><em>une séance de plus.</em></h1>
      <p>Explore les vidéos, avance à ton rythme et laisse la plateforme te proposer la suite.</p>
      <div class="chips">
        @for (s of sports; track s) {
          <a class="chip" [routerLink]="['/explore']" [queryParams]="{ sport: s }">{{ s }}</a>
        }
      </div>
    </section>

    @if (resume().length) {
      <div class="section-head">
        <div><span class="eyebrow">REPRENDS OÙ TU T'ES ARRÊTÉ</span><h2>Continuer</h2></div>
      </div>
      <div class="resume">
        @for (r of resume(); track r.content.id) {
          <a class="panel item" [routerLink]="['/content', r.content.id]">
            <span class="dot" [style.background]="color(r.content.sport)"></span>
            <div>
              <strong>{{ r.content.title }}</strong>
              <div class="bar"><div [style.width.%]="r.percent"></div></div>
              <small class="muted">{{ r.percent }} % regardé · reprise à {{ mmss(r.last_position_sec) }}</small>
            </div>
          </a>
        }
      </div>
    }

    <div class="section-head">
      <div>
        <span class="eyebrow">UNE PISTE POUR CONTINUER</span>
        <h2>Pour toi</h2>
      </div>
      @if (reco(); as r) {
        <span class="muted method">Méthode : {{ r.algorithm_name }}</span>
      }
    </div>
    @if (reco(); as r) {
      @if (r.fallback) {
        <p class="muted note">{{ r.reason }}</p>
      }
      <div class="grid">
        @for (item of r.items; track item.id) {
          <app-content-card [content]="item" [reason]="item.reason" />
        }
      </div>
    } @else {
      @if (note()) {
        <p class="muted note">{{ note() }}</p>
      }
      <div class="grid">
        @for (c of popular(); track c.id) {
          <app-content-card [content]="c" />
        }
      </div>
    }
  `,
  styles: [
    `
      .hero { position: relative; overflow: hidden; background: var(--surface); border: 1px solid var(--line); border-radius: 24px; padding: 40px; box-shadow: var(--shadow); }
      .hero::after { content: ''; position: absolute; right: -70px; top: -70px; width: 280px; height: 280px; border-radius: 50%; background: var(--accent); }
      .hero > * { position: relative; z-index: 1; }
      .hero h1 { font-size: clamp(48px, 6vw, 84px); line-height: .95; margin: 10px 0 14px; max-width: 700px; }
      .hero em { font-style: normal; color: var(--accent-text); }
      .hero p { color: var(--muted); max-width: 520px; line-height: 1.5; margin: 0 0 22px; }
      .chips { display: flex; gap: 8px; flex-wrap: wrap; }
      .chips .chip { display: inline-flex; align-items: center; }
      .resume { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }
      .item { display: flex; gap: 14px; padding: 16px; align-items: center; }
      .item > div { flex: 1; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
      .dot { width: 14px; height: 14px; border-radius: 50%; flex: none; }
      .bar { height: 6px; background: var(--surface-2); border-radius: 99px; overflow: hidden; }
      .bar div { height: 100%; background: var(--accent); }
      .method { font-size: 14px; }
      .note { margin: 0 0 14px; }
    `,
  ],
})
export class Home {
  private api = inject(Api);
  private auth = inject(Auth);

  readonly sports = SPORTS;
  readonly color = sportColor;
  readonly mmss = mmss;

  reco = signal<Reco | null>(null);
  popular = signal<Content[]>([]);
  resume = signal<ContinueItem[]>([]);
  note = signal('');

  firstName = () => (this.auth.user()?.name ?? '').split(' ')[0];

  constructor() {
    this.api.recommendations(8).subscribe({
      next: (r) => this.reco.set(r),
      error: () => {
        // moteur pas encore disponible cote serveur : on affiche les plus populaires
        this.note.set('Le moteur de recommandation n’est pas encore actif : voici les contenus populaires.');
        this.api.contents({ sort: 'popular', page_size: 8 }).subscribe({
          next: (p) => this.popular.set(p.items),
          error: () => {},
        });
      },
    });
    this.api.continueWatching().subscribe({ next: (r) => this.resume.set(r), error: () => {} });
  }
}