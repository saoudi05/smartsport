import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { switchMap } from 'rxjs';

import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Theme } from '../core/theme';
import { SPORTS } from '../shared/format';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <div class="page">
      <section class="brand">
        <div class="logo">SMARTSPORT</div>
        <div>
          <h1>Entraîne-toi plus malin.</h1>
          <p>Des vidéos, des exercices et des programmes recommandés selon ce que tu regardes vraiment.</p>
        </div>
      </section>

      <section class="form">
        <button class="btn ghost theme" (click)="theme.toggle()">
          {{ theme.mode() === 'dark' ? '☀ Mode clair' : '☾ Mode sombre' }}
        </button>
        <div class="tabs">
          <button class="chip" [class.on]="mode() === 'login'" (click)="mode.set('login')">Connexion</button>
          <button class="chip" [class.on]="mode() === 'register'" (click)="mode.set('register')">Inscription</button>
        </div>
        <h2>{{ mode() === 'login' ? 'Content de te revoir' : 'Crée ton compte' }}</h2>

        <form (ngSubmit)="submit()">
          @if (mode() === 'register') {
            <label for="name">Nom
              <input id="name" class="input" name="name" [(ngModel)]="name" placeholder="Votre nom" />
            </label>
          }
          <label for="email">Email
            <input id="email" class="input" type="email" name="email" [(ngModel)]="email" required placeholder="example@mail.com" />
          </label>
          <label for="password">Mot de passe
            <input id="password" class="input" type="password" name="password" [(ngModel)]="password" required placeholder="8 caractères minimum" />
          </label>

          @if (mode() === 'register') {
            <div class="muted label">Tes sports préférés</div>
            <div class="row">
              @for (s of sports; track s) {
                <button type="button" class="chip" [class.on]="chosenSports().includes(s)" (click)="toggleSport(s)">{{ s }}</button>
              }
            </div>
            <div class="muted label">Ton niveau</div>
            <div class="row">
              @for (l of levels; track l.v) {
                <button type="button" class="chip" [class.on]="level() === l.v" (click)="level.set(l.v)">{{ l.l }}</button>
              }
            </div>
          }

          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }
          <button class="btn" type="submit" [disabled]="loading()">
            {{ loading() ? 'Patiente…' : mode() === 'login' ? 'Se connecter' : 'Créer mon compte' }}
          </button>
        </form>
      </section>
    </div>
  `,
  styles: [
    `
      .page { min-height: 100vh; display: grid; grid-template-columns: 1fr 1fr; }
      .brand { background: var(--accent); color: var(--on-accent); padding: 56px; display: flex; flex-direction: column; justify-content: space-between; gap: 32px; }
      .logo { font: 700 28px 'Barlow Condensed', sans-serif; letter-spacing: .04em; }
      h1 { font-size: clamp(56px, 7vw, 96px); line-height: .92; }
      .brand p { font: 500 18px/1.5 Inter, sans-serif; max-width: 440px; }
      .form { padding: 56px; display: flex; flex-direction: column; gap: 18px; justify-content: center; max-width: 560px; position: relative; }
      .theme { position: absolute; top: 20px; right: 20px; min-height: 44px; }
      .tabs, .row { display: flex; gap: 8px; flex-wrap: wrap; }
      h2 { font-size: 40px; }
      form { display: flex; flex-direction: column; gap: 16px; }
      label { display: flex; flex-direction: column; gap: 6px; color: var(--muted); font: 500 13px Inter, sans-serif; }
      .label { font-size: 13px; }
      @media (max-width: 800px) { .page { grid-template-columns: 1fr; } .brand { padding: 32px; } .form { padding: 72px 32px 32px; } }
    `,
  ],
})
export class Login {
  private api = inject(Api);
  private auth = inject(Auth);
  private router = inject(Router);
  theme = inject(Theme);

  mode = signal<'login' | 'register'>('login');
  email = '';
  password = '';
  name = '';
  chosenSports = signal<string[]>([]);
  level = signal<string | null>(null);
  loading = signal(false);
  error = signal('');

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
      next: () => this.router.navigateByUrl('/'),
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