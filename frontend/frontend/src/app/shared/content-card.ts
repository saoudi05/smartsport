import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Content } from '../core/models';
import { durationLabel, levelLabel, sportColor, typeLabel } from './format';

@Component({
  selector: 'app-content-card',
  imports: [RouterLink],
  template: `
    <a class="card" [routerLink]="['/content', content().id]">
      <div class="thumb" [style.background]="color()">
        @if (content().thumbnail_url; as img) {
          <img [src]="img" [alt]="content().title" loading="lazy" />
        } @else {
          <span class="initial">{{ content().sport[0] }}</span>
        }
        <span class="badge type">{{ type() }}</span>
        @if (duration()) {
          <span class="badge dur">{{ duration() }}</span>
        }
      </div>
      <div class="body">
        <small>{{ content().sport }} · {{ level() }}</small>
        <h3>{{ content().title }}</h3>
                <div class="meta">
          @if (content().avg_rating !== null) {
            ★ {{ content().avg_rating }} ({{ content().ratings_count }})
          } @else {
            Pas encore noté
          }
          @if (score() !== undefined) {
            · score {{ score() }}
          }
        </div>
        @if (reason()) {
          <div class="why">✦ {{ reason() }}</div>
        }
      </div>
    </a>
  `,
  styles: [
    `
      .card { display: block; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; overflow: hidden; height: 100%; box-shadow: var(--shadow); transition: transform .15s, border-color .15s; }
      .card:hover { transform: translateY(-3px); border-color: var(--accent-text); }
      .thumb { position: relative; height: 150px; display: flex; align-items: center; justify-content: center; overflow: hidden; }
      .thumb img { width: 100%; height: 100%; object-fit: cover; }
      .initial { font: 700 64px 'Barlow Condensed', sans-serif; color: #0B1020; opacity: .8; }
      .badge { position: absolute; bottom: 10px; background: rgba(11, 16, 32, .85); color: #fff; border-radius: 8px; padding: 4px 8px; font: 600 12px Inter, sans-serif; }
      .type { left: 10px; }
      .dur { right: 10px; }
      .body { padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 6px; }
      small { color: var(--muted); font: 600 11px Inter, sans-serif; letter-spacing: .08em; text-transform: uppercase; }
      h3 { font-size: 22px; line-height: 1.1; }
      .meta { color: var(--muted); font-size: 13px; }
      .why { color: var(--accent-text); font-size: 13px; line-height: 1.35; border-top: 1px solid var(--line); padding-top: 10px; margin-top: 4px; }
    `,
  ],
})
export class ContentCard {
  content = input.required<Content>();
  reason = input<string>();
  score = input<number>();
  
  color = computed(() => sportColor(this.content().sport));
  level = computed(() => levelLabel(this.content().level));
  type = computed(() => typeLabel(this.content().type));
  duration = computed(() => durationLabel(this.content().duration_sec));
}