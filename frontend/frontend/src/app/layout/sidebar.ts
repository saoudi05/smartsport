import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { Auth } from '../core/auth';
import { Theme } from '../core/theme';

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <aside>
      <a class="brand" routerLink="/">
        <span class="mark">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg>
        </span>
        SMARTSPORT
      </a>

      <p class="label">TON ESPACE</p>
      <nav aria-label="Navigation principale">
        <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-8 9 8M5 10v10h14V10" /></svg>Accueil
        </a>
        <a routerLink="/explore" routerLinkActive="active">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></svg>Explorer
        </a>
        <a routerLink="/favorites" routerLinkActive="active">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z" /></svg>Mes favoris
        </a>
      </nav>

      @if (auth.isAdmin()) {
        <p class="label">ADMINISTRATION</p>
        <nav aria-label="Administration">
          <a routerLink="/admin/algorithms" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /></svg>Algorithmes
          </a>
          <a routerLink="/admin/interactions" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>Interactions
          </a>
          <a routerLink="/admin/passages" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>Carte des passages
          </a>
          <a routerLink="/admin/import" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 21h16" /></svg>Import JSON
          </a>
        </nav>
      }

      <div class="note">
        <span>LE TERRAIN</span>
        <p>Bouger.<br />Observer.<br />Progresser.</p>
        <small>Des séances choisies selon ce que tu regardes vraiment.</small>
      </div>

      <div class="foot">
        <button class="btn ghost" (click)="theme.toggle()">
          {{ theme.mode() === 'dark' ? '☀ Mode clair' : '☾ Mode sombre' }}
        </button>
        <div class="who">
          <span>{{ auth.user()?.name || auth.user()?.email }}</span>
          <button class="link" (click)="auth.logout()">Déconnexion</button>
        </div>
      </div>
    </aside>
  `,
  styles: [
    `
      aside { position: sticky; top: 0; height: 100vh; overflow-y: auto; padding: 24px 18px; display: flex; flex-direction: column; gap: 6px; background: var(--surface); border-right: 1px solid var(--line); }
      .brand { display: flex; align-items: center; gap: 10px; font: 700 26px 'Barlow Condensed', sans-serif; letter-spacing: .04em; margin-bottom: 18px; }
      .mark { background: var(--accent); color: var(--on-accent); width: 34px; height: 34px; border-radius: 9px; display: flex; align-items: center; justify-content: center; }
      .label { margin: 8px 12px 4px; font: 600 11px Inter, sans-serif; letter-spacing: .12em; color: var(--muted); }
      nav { display: flex; flex-direction: column; gap: 4px; }
      nav a { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 0 14px; border-radius: 12px; color: var(--muted); font-weight: 500; }
      nav a:hover { color: var(--text); background: var(--surface-2); }
      nav a.active { background: var(--accent); color: var(--on-accent); font-weight: 600; }
      nav svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
      .note { margin-top: 24px; padding: 18px; border-radius: 16px; background: var(--surface-2); }
      .note span { font: 600 11px Inter, sans-serif; letter-spacing: .12em; color: var(--accent-text); }
      .note p { margin: 8px 0; font: 700 28px/1 'Barlow Condensed', sans-serif; text-transform: uppercase; }
      .note small { color: var(--muted); line-height: 1.4; display: block; }
      .foot { margin-top: auto; padding-top: 16px; display: flex; flex-direction: column; gap: 12px; }
      .who { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 14px; }
      .who span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
      .link { background: none; border: 0; color: var(--accent-text); font: 600 14px Inter, sans-serif; cursor: pointer; min-height: 44px; }
      @media (max-width: 900px) {
        aside { position: static; height: auto; overflow: visible; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 12px; padding: 12px 16px; border-right: 0; border-bottom: 1px solid var(--line); }
        .brand { margin: 0; }
        .label, .note { display: none; }
        nav { flex-wrap: wrap; }
        nav { flex-direction: row; }
        .foot { margin: 0 0 0 auto; flex-direction: row; align-items: center; }
        .who span { display: none; }
      }
    `,
  ],
})
export class Sidebar {
  auth = inject(Auth);
  theme = inject(Theme);
}