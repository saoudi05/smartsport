import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { Api } from '../core/api';
import { Content } from '../core/models';
import { Tracker } from '../core/tracker';
import { ContentCard } from '../shared/content-card';
import { durationLabel, levelLabel, sportColor, typeLabel, youtubeId } from '../shared/format';

declare const YT: any;

function loadYoutubeApi(): Promise<void> {
  return new Promise((resolve) => {
    const w = window as any;
    if (w.YT?.Player) {
      resolve();
      return;
    }
    const previous = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve();
    };
    if (!document.getElementById('yt-api')) {
      const script = document.createElement('script');
      script.id = 'yt-api';
      script.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(script);
    }
  });
}

@Component({
  selector: 'app-watch',
  imports: [ContentCard],
  template: `
    @if (error()) {
      <p class="error">{{ error() }}</p>
    } @else if (content(); as c) {
      <div class="layout">
        <article>
          @if (ytId()) {
            <div class="player"><div id="yt-host"></div></div>
            @if (tracker(); as t) {
              <p class="track muted" role="status">● {{ label(t.state()) }}</p>
            }
          } @else {
            <div class="still" [style.background]="color(c.sport)">
              @if (c.thumbnail_url; as img) {
                <img [src]="img" [alt]="c.title" />
              } @else {
                <span>{{ c.sport[0] }}</span>
              }
            </div>
          }

          <span class="eyebrow">{{ c.sport }} · {{ levelLabel(c.level) }} · {{ typeLabel(c.type) }}@if (durationLabel(c.duration_sec)) { · {{ durationLabel(c.duration_sec) }} }</span>
          <h1>{{ c.title }}</h1>

          <div class="actions">
            <button class="btn" [class.ghost]="!isFav()" [class.on]="isFav()" [attr.aria-pressed]="isFav()" (click)="toggleFav()">
              {{ isFav() ? '♥ Dans mes favoris' : '♡ Ajouter aux favoris' }}
            </button>
            <div class="stars" role="group" aria-label="Ta note" (mouseleave)="hover.set(0)">
              @for (n of stars; track n) {
                <button [class.on]="n <= (hover() || myStars())" [attr.aria-label]="'Noter ' + n + ' sur 5'" (mouseenter)="hover.set(n)" (click)="rate(n)">★</button>
              }
            </div>
            <span class="muted">
              @if (c.avg_rating !== null) { ★ {{ c.avg_rating }} ({{ c.ratings_count }} notes) } @else { Pas encore noté }
            </span>
          </div>

          <p class="desc">{{ c.description }}</p>
          <div class="tags">
            @for (t of c.tags; track t) {
              <span class="chip tag">{{ t }}</span>
            }
          </div>
        </article>

        <aside>
          <h3>Dans le même sport</h3>
          @for (r of related(); track r.id) {
            <app-content-card [content]="r" />
          }
        </aside>
      </div>
    } @else {
      <p class="muted">Chargement…</p>
    }
  `,
  styles: [
    `
      .layout { display: grid; grid-template-columns: 1fr 300px; gap: 32px; align-items: start; }
      article { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
      .player { aspect-ratio: 16 / 9; border-radius: 16px; overflow: hidden; background: #000; box-shadow: var(--shadow); }
      .still { aspect-ratio: 16 / 9; border-radius: 16px; overflow: hidden; display: flex; align-items: center; justify-content: center; }
      .still img { width: 100%; height: 100%; object-fit: cover; }
      .still span { font: 700 120px 'Barlow Condensed', sans-serif; color: #0B1020; opacity: .8; }
      .track { margin: 0; font-size: 13px; }
      h1 { font-size: clamp(36px, 5vw, 56px); line-height: 1; }
      .actions { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
      .stars { display: flex; }
      .stars button { background: none; border: 0; font-size: 28px; color: var(--line); cursor: pointer; min-width: 44px; min-height: 44px; }
      .stars button.on { color: #F5A623; }
      .desc { color: var(--muted); line-height: 1.6; max-width: 720px; white-space: pre-line; margin: 0; }
      .tags { display: flex; gap: 8px; flex-wrap: wrap; }
      .tag { min-height: 32px; padding: 0 12px; cursor: default; }
      aside { display: flex; flex-direction: column; gap: 16px; }
      aside h3 { font-size: 26px; }
      @media (max-width: 1000px) { .layout { grid-template-columns: 1fr; } }
    `,
  ],
})
export class Watch implements OnDestroy {
  private route = inject(ActivatedRoute);
  private api = inject(Api);

  readonly stars = [1, 2, 3, 4, 5];
  readonly color = sportColor;
  readonly levelLabel = levelLabel;
  readonly typeLabel = typeLabel;
  readonly durationLabel = durationLabel;

  content = signal<Content | null>(null);
  related = signal<Content[]>([]);
  error = signal('');
  isFav = signal(false);
  myStars = signal(0);
  hover = signal(0);
  tracker = signal<Tracker | null>(null);
  ytId = computed(() => youtubeId(this.content()?.video_url));

  private id = 0;
  private player: any = null;
  private startAt = 0;
  private ticker: ReturnType<typeof setInterval> | null = null;
  private seconds = 0;
  private lastState = -1;
  private lastRate = 1;
  private readonly onVisibility = () =>
    this.tracker()?.visibility(document.visibilityState === 'visible', this.position());

  constructor() {
    this.route.paramMap.subscribe((p) => this.open(Number(p.get('id'))));
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.teardown();
  }

  label(state: string): string {
    switch (state) {
      case 'ok': return 'Interactions enregistrées';
      case 'pending': return 'Envoi des interactions…';
      case 'off': return 'Collecte détaillée indisponible (serveur)';
      default: return 'Collecte prête';
    }
  }

  toggleFav(): void {
    const call = this.isFav() ? this.api.removeFavorite(this.id) : this.api.addFavorite(this.id);
    call.subscribe({ next: () => this.isFav.update((v) => !v) });
  }

  rate(stars: number): void {
    const id = this.id;
    this.api.rate(id, stars).subscribe({
      next: () => {
        this.myStars.set(stars);
        this.api.content(id).subscribe({ next: (c) => this.id === id && this.content.set(c) });
      },
    });
  }

  // ---------- ouverture d'un contenu ----------
  private open(id: number): void {
    this.teardown();
    this.id = id;
    this.content.set(null);
    this.related.set([]);
    this.error.set('');
    this.isFav.set(false);
    this.myStars.set(0);

    this.api.content(id).subscribe({
      next: (c) => {
        if (this.id !== id) return;
        this.content.set(c);
        this.api.click(id).subscribe({ error: () => {} });
        this.api.contents({ sport: c.sport, sort: 'popular', page_size: 5 }).subscribe({
          next: (p) => this.id === id && this.related.set(p.items.filter((x) => x.id !== id).slice(0, 4)),
          error: () => {},
        });
        if (this.ytId()) {
          this.api.getProgress(id).subscribe({
            next: (p) => {
              this.startAt = p.percent < 95 ? p.last_position_sec : 0;
              this.mount(id, 0);
            },
            error: () => {
              this.startAt = 0;
              this.mount(id, 0);
            },
          });
        }
      },
      error: () => this.error.set('Contenu introuvable.'),
    });
    this.api.favorites().subscribe({
      next: (f) => this.id === id && this.isFav.set(f.some((x) => x.id === id)),
      error: () => {},
    });
  }

  // ---------- lecteur YouTube ----------
  private mount(id: number, attempt: number): void {
    loadYoutubeApi().then(() => this.create(id, attempt));
  }

  private create(id: number, attempt: number): void {
    if (this.id !== id) return;
    if (!document.getElementById('yt-host')) {
      if (attempt < 20) setTimeout(() => this.create(id, attempt + 1), 100);
      return;
    }
    const videoId = this.ytId();
    if (!videoId) return;

    const tracker = new Tracker(id, (events) => this.api.sendEvents(events));
    this.tracker.set(tracker);
    if (this.startAt > 0) tracker.start(this.startAt);

    this.player = new YT.Player('yt-host', {
      videoId,
      width: '100%',
      height: '100%',
      playerVars: { start: Math.floor(this.startAt), rel: 0, modestbranding: 1 },
      events: {
        onStateChange: (e: any) => this.onState(e.data),
        onPlaybackRateChange: (e: any) => this.onRate(e.data),
      },
    });
  }

  private position(): number {
    return this.player?.getCurrentTime?.() ?? 0;
  }

  private playbackRate(): number {
    return this.player?.getPlaybackRate?.() ?? 1;
  }

  private onState(state: number): void {
    const t = this.tracker();
    if (!t || !this.player) return;
    const pos = this.position();
    if (state === 1) {
      t.playing(pos, this.playbackRate(), this.lastState === 3);
      this.startTicker();
    } else if (state === 2) {
      t.pause(pos);
      this.stopTicker();
      this.saveProgress();
    } else if (state === 0) {
      t.ended(pos);
      this.stopTicker();
      this.saveProgress();
    } else if (state === 3) {
      if (this.lastState === 1) t.waiting(pos);
      this.stopTicker();
    }
    this.lastState = state;
  }

  private onRate(newRate: number): void {
    this.tracker()?.rateChange(this.lastRate, newRate, this.position());
    this.lastRate = newRate;
  }

  private startTicker(): void {
    this.stopTicker();
    this.seconds = 0;
    this.ticker = setInterval(() => {
      if (!this.player) return;
      this.tracker()?.tick(this.position(), this.playbackRate());
      if (++this.seconds % 10 === 0) this.saveProgress();
    }, 1000);
  }

  private stopTicker(): void {
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
  }

  private saveProgress(): void {
    const duration = this.player?.getDuration?.() ?? 0;
    if (!duration) return;
    const current = this.position();
    const percent = Math.min(100, Math.round((current / duration) * 1000) / 10);
    this.api.saveProgress(this.id, Math.floor(current), percent).subscribe({ error: () => {} });
  }

  private teardown(): void {
    this.stopTicker();
    if (this.player) {
      this.saveProgress();
      this.tracker()?.destroy(this.position());
      try {
        this.player.destroy();
      } catch {
        /* lecteur deja detruit */
      }
      this.player = null;
    }
    this.tracker.set(null);
    this.lastState = -1;
    this.lastRate = 1;
  }
}