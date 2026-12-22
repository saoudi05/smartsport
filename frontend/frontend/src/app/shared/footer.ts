import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Logo } from './logo';

@Component({
  selector: 'app-footer',
  imports: [RouterLink, Logo],
  template: `
    <footer>
      <div class="cols">
        <div class="about">
          <app-logo />
          <p>Une plateforme de vidéos, d'exercices et de programmes sportifs, recommandés selon ce que tu regardes vraiment.</p>
        </div>
        <nav aria-label="Liens du pied de page">
          <h4>Plateforme</h4>
          <a routerLink="/">Accueil</a>
          <a routerLink="/explore">Explorer</a>
          <a routerLink="/favorites">Mes favoris</a>
          <a routerLink="/calibration">Mes goûts</a>
        </nav>
        <nav aria-label="Aide">
          <h4>Aide</h4>
          <a routerLink="/guide">Guide d'utilisation</a>
          <a routerLink="/guide" fragment="confidentialite">Données et vie privée</a>
        </nav>
        <div class="proj">
          <h4>Projet</h4>
          <p>Projet universitaire · module « Systèmes de recommandation ».</p>
          <p class="muted small">Les vidéos sont diffusées par leurs plateformes d'origine (lecteur intégré).</p>
        </div>
      </div>
      <div class="bar">
        <span>© {{ year }} SmartSport. Tous droits réservés.</span>
        <span class="muted">Angular · FastAPI · PostgreSQL</span>
      </div>
    </footer>
  `,
  styles: [
    `
      footer { margin-top: 64px; border-top: 1px solid var(--line); padding-top: 32px; }
      .cols { display: grid; grid-template-columns: 1.6fr 1fr 1fr 1.4fr; gap: 32px; }
      .about p { color: var(--muted); line-height: 1.5; max-width: 320px; margin: 14px 0 0; font-size: 14px; }
      h4 { font-size: 16px; letter-spacing: .08em; color: var(--muted); margin-bottom: 12px; }
      nav { display: flex; flex-direction: column; gap: 4px; }
      nav a { display: inline-flex; align-items: center; min-height: 36px; font-size: 14px; }
      nav a:hover { color: var(--accent-text); }
      .proj p { margin: 0 0 8px; font-size: 14px; line-height: 1.5; }
      .small { font-size: 12px; }
      .bar { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 28px; padding: 16px 0 24px; border-top: 1px solid var(--line); font-size: 13px; }
      @media (max-width: 900px) { .cols { grid-template-columns: 1fr 1fr; } }
      @media (max-width: 520px) { .cols { grid-template-columns: 1fr; } }
    `,
  ],
})
export class Footer {
  year = new Date().getFullYear();
}