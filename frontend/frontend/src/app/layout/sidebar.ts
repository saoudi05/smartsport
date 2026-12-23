import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { Auth } from '../core/auth';
import { Logo } from '../shared/logo';

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, Logo],
  template: `
    <aside>
      <a class="brand" routerLink="/" aria-label="SmartSport - accueil"><app-logo /></a>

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
        <a routerLink="/calibration" routerLinkActive="active">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11v9H4v-9zM7 11l4-8a2 2 0 012 2v4h6a2 2 0 012 2l-1 7a2 2 0 01-2 2H7" /></svg>Mes goûts
        </a>
        <a routerLink="/guide" routerLinkActive="active">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 114 2c-.8.6-1.5 1-1.5 2M12 17h.01" /></svg>Guide
        </a>
      </nav>

      @if (auth.isAdmin()) {
        <p class="label">ADMINISTRATION</p>
        <nav aria-label="Administration">
          <a routerLink="/admin/dashboard" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13a8 8 0 0116 0M12 13l4-4M3 18h18" /></svg>Tableau de bord
          </a>
          <a routerLink="/admin/algorithms" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /></svg>Algorithmes
          </a>
          <a routerLink="/admin/contents" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M10 9l5 3-5 3z" /></svg>Contenus
          </a>
          <a routerLink="/admin/users" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.8a3.5 3.5 0 010 6.4M18 14.8c2 .6 3.2 2.3 3.5 5.2" /></svg>Utilisateurs
          </a>
          <a routerLink="/admin/interactions" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>Interactions
          </a>
          <a routerLink="/admin/passages" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>Carte des passages
          </a>
          <a routerLink="/admin/segments" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7" cy="7" r="4" /><circle cx="17" cy="9" r="3" /><circle cx="11" cy="17" r="4" /></svg>Segments
          </a>
          <a routerLink="/admin/evaluation" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6M10 3v6L5 19a2 2 0 002 3h10a2 2 0 002-3l-5-10V3" /></svg>Évaluation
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
      .brand { display: inline-flex; margin: 0 0 18px 4px; }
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
}