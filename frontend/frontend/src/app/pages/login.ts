import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';

import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Logo } from '../shared/logo';
import { SPORTS } from '../shared/format';
import { ThemeToggle } from '../shared/theme-toggle';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, Logo, ThemeToggle],
  template: `
    <div class="page">
      <section class="hero">
        <app-logo />
        <div class="pitch">
          <span class="eyebrow">PLATEFORME SPORTIVE</span>
          <h1>Entraîne-toi <em>plus malin.</em></h1>
          <p>Des vidéos, des exercices et des programmes recommandés selon ce que tu regardes vraiment.</p>
          <ul>
            <li><span class="dot"></span>Des recommandations expliquées, jamais au hasard</li>
            <li><span class="dot"></span>Ta progression sauvegardée sur chaque vidéo</li>
            <li><span class="dot"></span>Football, running, yoga, natation, fitness…</li>
          </ul>
        </div>
        <small>Projet universitaire · Systèmes de recommandation</small>
      </section>

      <section class="side">
        <div class="top">
          <a class="muted help" routerLink="/guide">Besoin d'aide ?</a>
          <app-theme-toggle />
        </div>

        <div class="card panel">
          <div class="tabs" role="tablist">
            <button class="tab" role="tab" [attr.aria-selected]="mode() === 'login'" [class.on]="mode() === 'login'" (click)="mode.set('login')">Connexion</button>
            <button class="tab" role="tab" [attr.aria-selected]="mode() === 'register'" [class.on]="mode() === 'register'" (click)="mode.set('register')">Inscription</button>
          </div>
          <h2>{{ mode() === 'login' ? 'Content de te revoir' : 'Crée ton compte' }}</h2>
          <p class="muted sub">{{ mode() === 'login' ? 'Connecte-toi pour retrouver tes séances.' : 'Quelques infos pour personnaliser ton accueil.' }}</p>

          <form (ngSubmit)="submit()">
            @if (mode() === 'register') {
              <label for="name">Nom
                <input id="name" class="input" name="name" [(ngModel)]="name" placeholder="Sara" autocomplete="name" />
              </label>
            }
            <label for="email">Email
              <input id="email" class="input" type="email" name="email" [(ngModel)]="email" required placeholder="sara@mail.com" autocomplete="email" />
            </label>
            <label for="password">Mot de passe
              <span class="pwd">
                <input id="password" class="input" [type]="show() ? 'text' : 'password'" name="password" [(ngModel)]="password" required
                       placeholder="8 caractères minimum" [attr.autocomplete]="mode() === 'login' ? 'current-password' : 'new-password'" />
                <button type="button" class="eye" (click)="show.set(!show())" [attr.aria-label]="show() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'">
                  {{ show() ? 'Masquer' : 'Afficher' }}
                </button>
              </span>
            </label>

            @if (mode() === 'register') {
              <fieldset>
                <legend>Tes sports préférés</legend>
                <div class="row">
                  @for (s of sports; track s) {
                    <button type="button" class="chip" [class.on]="chosenSports().includes(s)" [attr.aria-pressed]="chosenSports().includes(s)" (click)="toggleSport(s)">{{ s }}</button>
                  }
                </div>
              </fieldset>
              <fieldset>
                <legend>Ton niveau</legend>
                <div class="row">
                  @for (l of levels; track l.v) {
                    <button type="button" class="chip" [class.on]="level() === l.v" [attr.aria-pressed]="level() === l.v" (click)="level.set(l.v)">{{ l.l }}</button>
                  }
                </div>
              </fieldset>
            }

            @if (error()) {
              <p class="error" role="alert">{{ error() }}</p>
            }
            <button class="btn submit" type="submit" [disabled]="loading()">
              {{ loading() ? 'Patiente…' : mode() === 'login' ? 'Se connecter' : 'Créer mon compte' }}
            </button>
          </form>

          <p class="switch muted">
            @if (mode() === 'login') {
              Pas encore de compte ? <button class="link" type="button" (click)="mode.set('register')">Inscris-toi</button>
            } @else {
              Déjà inscrit ? <button class="link" type="button" (click)="mode.set('login')">Connecte-toi</button>
            }
          </p>
        </div>

        <footer>
          <span>© {{ year }} SmartSport</span>
          <a routerLink="/guide">Guide d'utilisation</a>
        </footer>
      </section>
    </div>
  `,
  styles: [
    `
      .page { min-height: 100vh; display: grid; grid-template-columns: 1.1fr 1fr; }
      .hero { --accent-text: #C8F31D; position: relative; overflow: hidden; background: #0B1020; color: #F5F7FF; padding: 44px 56px; display: flex; flex-direction: column; justify-content: space-between; gap: 32px; }
      .hero::before { content: ''; position: absolute; inset: auto -20% -35% auto; width: 620px; height: 620px; border-radius: 50%; border: 56px solid rgba(200, 243, 29, .12); }
      .hero::after { content: ''; position: absolute; inset: auto -5% -15% auto; width: 380px; height: 380px; border-radius: 50%; border: 36px solid rgba(200, 243, 29, .2); }
      .hero > * { position: relative; z-index: 1; }
      .hero .eyebrow { color: #C8F31D; }
      h1 { font-size: clamp(52px, 6.4vw, 88px); line-height: .94; margin: 10px 0 18px; }
      h1 em { font-style: normal; color: #C8F31D; }
      .pitch p { font: 400 18px/1.55 Inter, sans-serif; max-width: 460px; color: #C7CEE8; margin: 0 0 22px; }
      ul { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 12px; font-size: 15px; }
      li { display: flex; align-items: center; gap: 12px; }
      .dot { width: 8px; height: 8px; border-radius: 50%; background: #C8F31D; flex: none; }
      .hero small { color: #8F9ABF; }

      .side { display: flex; flex-direction: column; padding: 20px 40px 24px; min-height: 100vh; }
      .top { display: flex; align-items: center; justify-content: flex-end; gap: 16px; }
      .help { font-size: 14px; }
      .help:hover { color: var(--accent-text); }
      .card { width: 100%; max-width: 480px; margin: auto; padding: 32px; }
      .tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; background: var(--surface-2); border-radius: 12px; margin-bottom: 24px; }
      .tab { min-height: 44px; border: 0; border-radius: 9px; background: transparent; color: var(--muted); font: 600 14px Inter, sans-serif; cursor: pointer; }
      .tab.on { background: var(--accent); color: var(--on-accent); }
      h2 { font-size: 38px; }
      .sub { margin: 6px 0 22px; font-size: 14px; }
      form { display: flex; flex-direction: column; gap: 16px; }
      label { display: flex; flex-direction: column; gap: 6px; color: var(--muted); font: 500 13px Inter, sans-serif; }
      .pwd { position: relative; display: block; }
      .pwd .input { padding-right: 96px; }
      .eye { position: absolute; right: 6px; top: 3px; min-height: 40px; padding: 0 12px; border: 0; background: none; color: var(--accent-text); font: 600 13px Inter, sans-serif; cursor: pointer; }
      fieldset { border: 0; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 8px; }
      legend { padding: 0; margin-bottom: 8px; color: var(--muted); font: 500 13px Inter, sans-serif; }
      .row { display: flex; gap: 8px; flex-wrap: wrap; }
      .submit { width: 100%; margin-top: 4px; }
      .switch { text-align: center; margin: 18px 0 0; font-size: 14px; }
      .link { background: none; border: 0; padding: 0; color: var(--accent-text); font: 600 14px Inter, sans-serif; cursor: pointer; }
      footer { display: flex; justify-content: space-between; gap: 12px; color: var(--muted); font-size: 13px; padding-top: 20px; }
      footer a:hover { color: var(--accent-text); }

      @media (max-width: 900px) {
        .page { grid-template-columns: 1fr; }
        .hero { padding: 28px 24px; gap: 20px; }
        .pitch ul, .hero small { display: none; }
        h1 { font-size: 52px; }
        .side { min-height: 0; padding: 16px; }
        .card { padding: 22px; margin: 8px auto 16px; }
      }
    `,
  ],
})
export class Login {
  private api = inject(Api);
  private auth = inject(Auth);
  private router = inject(Router);

  mode = signal<'login' | 'register'>('login');
  email = '';
  password = '';
  name = '';
  show = signal(false);
  chosenSports = signal<string[]>([]);
  level = signal<string | null>(null);
  loading = signal(false);
  error = signal('');
  year = new Date().getFullYear();

  sports = SPORTS;
  levels = [
    { v: 'beginner', l: 'Débutant' },
    { v: 'intermediate', l: 'Intermédiaire' },
    { v: 'advanced', l: 'Avancé' },
  ];

  toggleSport(sport: string): void {
    this.chosenSports.update((list) =>
      list.includes(sport) ? list.filter((s) => s !== sport) : [...list, sport],
    );
  }

  submit(): void {
    this.error.set('');
    this.loading.set(true);

    const request$ =
      this.mode() === 'register'
        ? this.api
            .register({
              email: this.email,
              password: this.password,
              name: this.name,
              level: this.level(),
              preferred_sports: this.chosenSports(),
            })
            .pipe(switchMap(() => this.auth.login(this.email, this.password)))
        : this.auth.login(this.email, this.password);

    request$.subscribe({
      next: () => this.router.navigateByUrl(this.mode() === 'register' ? '/calibration' : '/'),
      error: (err) => {
        this.loading.set(false);
        this.error.set(this.message(err.status));
      },
    });
  }

  private message(status: number): string {
    switch (status) {
      case 401: return 'Email ou mot de passe incorrect.';
      case 409: return 'Cet email est déjà utilisé.';
      case 422: return "Vérifie l'email et le mot de passe (8 caractères minimum).";
      case 0: return 'Impossible de joindre le serveur (http://localhost:8000).';
      default: return 'Une erreur est survenue.';
    }
  }
}