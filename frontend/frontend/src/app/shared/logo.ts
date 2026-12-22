import { Component, input } from '@angular/core';

/** Logo SmartSport : pastille citron avec un "S" de piste d'athletisme et un ballon. */
@Component({
  selector: 'app-logo',
  template: `
    <span class="logo" [class.compact]="compact()">
      <svg class="mark" viewBox="0 0 32 32" role="img" aria-label="SmartSport">
        <rect width="32" height="32" rx="9" fill="var(--accent)" />
        <path d="M21.5 10c-1.6-1.8-9.5-2-9.5 2.6 0 4.6 10 2.2 10 7.2 0 4.2-8 4.4-11.5 1.6"
              fill="none" stroke="var(--on-accent)" stroke-width="3" stroke-linecap="round" />
        <circle cx="24.5" cy="7.5" r="2.2" fill="var(--on-accent)" />
      </svg>
      @if (!compact()) {
        <span class="word">SMART<b>SPORT</b></span>
      }
    </span>
  `,
  styles: [
    `
      .logo { display: inline-flex; align-items: center; gap: 10px; }
      .mark { width: 32px; height: 32px; flex: none; }
      .word { font: 700 24px/1 'Barlow Condensed', sans-serif; letter-spacing: .06em; }
      .word b { color: var(--accent-text); font-weight: 700; }
    `,
  ],
})
export class Logo {
  compact = input(false);
}