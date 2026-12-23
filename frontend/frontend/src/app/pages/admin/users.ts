import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Account, AccountForm, AdminCrud, errorText } from '../../core/admin-crud';
import { Auth } from '../../core/auth';
import { DataSource } from '../../core/models';
import { SPORTS, levelLabel } from '../../shared/format';
import { Modal } from '../../shared/modal';

@Component({
  selector: 'app-admin-users',
  imports: [DatePipe, FormsModule, Modal],
  template: `
    <span class="eyebrow">ADMINISTRATION</span>
    <div class="head">
      <h1>Utilisateurs</h1>
      <button class="btn" (click)="edit(null)">Ajouter un utilisateur</button>
    </div>

    <form class="filters" (ngSubmit)="reload()">
      <input class="input q" name="q" placeholder="Nom ou email" aria-label="Rechercher par nom ou email" [(ngModel)]="filters.q" />
      <select class="input" name="data" aria-label="Comptes" [(ngModel)]="filters.data" (ngModelChange)="reload()">
        <option value="real">Comptes réels</option>
        <option value="synthetic">Comptes synthétiques</option>
        <option value="all">Tous les comptes</option>
      </select>
      <select class="input" name="role" aria-label="Rôle" [(ngModel)]="filters.role" (ngModelChange)="reload()">
        <option value="">Tous les rôles</option>
        <option value="user">Utilisateurs</option>
        <option value="admin">Admins</option>
      </select>
      <select class="input" name="sort" aria-label="Trier par" [(ngModel)]="filters.sort" (ngModelChange)="reload()">
        <option value="recent">Plus récents</option>
        <option value="active">Plus actifs</option>
      </select>
      <button class="btn ghost" type="submit">Rechercher</button>
    </form>

    @if (notice()) { <p class="notice" role="status">{{ notice() }}</p> }
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

    <div class="panel scroll">
      <table>
        <thead>
          <tr><th>Utilisateur</th><th>Rôle</th><th>Niveau</th><th>Sports préférés</th><th class="num">Interactions</th><th>Dernière activité</th><th>Actions</th></tr>
        </thead>
        <tbody>
          @for (u of items(); track u.id) {
            <tr>
              <td>
                <strong>{{ u.name || 'Sans nom' }}</strong>
                @if (u.id === me()) { <span class="tag">toi</span> }
                @if (u.synthetic) { <span class="tag">synthétique</span> }
                <br /><span class="muted">{{ u.email }}</span>
              </td>
              <td [class.admin]="u.role === 'admin'">{{ u.role === 'admin' ? 'Admin' : 'Utilisateur' }}</td>
              <td>{{ u.level ? levelLabel(u.level) : '—' }}</td>
              <td>{{ u.preferred_sports.join(', ') || '—' }}</td>
              <td class="num">{{ u.interactions }}</td>
              <td>{{ u.last_activity ? (u.last_activity | date: 'dd/MM/yyyy') : 'Jamais' }}<br /><span class="muted small">inscrit le {{ u.created_at | date: 'dd/MM/yyyy' }}</span></td>
              <td>
                <div class="acts">
                  <button class="link" [attr.aria-label]="'Modifier ' + u.email" (click)="edit(u)">Modifier</button>
                  @if (u.id !== me()) { <button class="link danger" [attr.aria-label]="'Supprimer ' + u.email" (click)="askDelete(u)">Supprimer</button> }
                </div>
              </td>
            </tr>
          }
        </tbody>
      </table>
      @if (!items().length) { <p class="muted empty">{{ loading() ? 'Chargement…' : 'Aucun utilisateur pour ces filtres.' }}</p> }
    </div>

    <div class="pager">
      <button class="btn ghost" [disabled]="page() <= 1" (click)="go(-1)">← Précédent</button>
      <span class="muted">Page {{ page() }} / {{ pages() }} · {{ total() }} compte(s)</span>
      <button class="btn ghost" [disabled]="page() >= pages()" (click)="go(1)">Suivant →</button>
    </div>

    @if (form(); as f) {
      <app-modal [heading]="editing() ? 'Modifier le compte' : 'Ajouter un utilisateur'" (closed)="form.set(null)">
        <form class="form" (ngSubmit)="save()">
          <label>Nom
            <input class="input" name="name" maxlength="120" autocomplete="off" [(ngModel)]="f.name" />
          </label>
          <label>Email
            <input class="input" type="email" name="email" required autocomplete="off" [(ngModel)]="f.email" />
          </label>
          <label>{{ editing() ? 'Nouveau mot de passe (vide = inchangé)' : 'Mot de passe (8 caractères minimum)' }}
            <input class="input" type="password" name="password" minlength="8" maxlength="64" autocomplete="new-password" [(ngModel)]="f.password" />
          </label>
          <label>Rôle
            <select class="input" name="role" [disabled]="editing()?.id === me()" [(ngModel)]="f.role">
              <option value="user">Utilisateur</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          <label>Niveau
            <select class="input" name="level" [(ngModel)]="f.level">
              <option [ngValue]="null">Non précisé</option>
              @for (l of levels; track l) { <option [ngValue]="l">{{ levelLabel(l) }}</option> }
            </select>
          </label>
          <fieldset class="wide">
            <legend>Sports préférés</legend>
            @for (s of sports; track s) {
              <button type="button" class="chip" [class.on]="f.preferred_sports.includes(s)" [attr.aria-pressed]="f.preferred_sports.includes(s)" (click)="toggleSport(f, s)">{{ s }}</button>
            }
          </fieldset>
          @if (formError()) { <p class="wide error" role="alert">{{ formError() }}</p> }
          <div class="wide end">
            <button type="button" class="btn ghost" (click)="form.set(null)">Annuler</button>
            <button type="submit" class="btn" [disabled]="busy() || !valid(f)">{{ busy() ? 'Enregistrement…' : 'Enregistrer' }}</button>
          </div>
        </form>
      </app-modal>
    }

    @if (target(); as t) {
      <app-modal heading="Supprimer ce compte ?" (closed)="target.set(null)">
        <p><strong>{{ t.name || 'Sans nom' }}</strong> · {{ t.email }}</p>
        <p>
          @if (t.interactions) { Ses {{ t.interactions }} interaction(s), avec les favoris, notes et événements de lecture, seront supprimées aussi. Les recommandations ne les utiliseront plus. }
          La suppression est définitive.
        </p>
        @if (formError()) { <p class="error" role="alert">{{ formError() }}</p> }
        <div class="end">
          <button class="btn ghost" (click)="target.set(null)">Annuler</button>
          <button class="btn red" [disabled]="busy()" (click)="remove(t)">Supprimer</button>
        </div>
      </app-modal>
    }
  `,
  styles: [
    `
      h1 { font-size: clamp(38px, 10vw, 56px); }
      .head { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; margin-bottom: 18px; }
      .filters { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
      .filters .input { width: auto; flex: 0 1 190px; }
      .filters .q { flex: 1 1 220px; }
      .notice { background: var(--surface-2); border-left: 4px solid var(--accent-text); padding: 10px 14px; border-radius: 8px; }
      .scroll { overflow-x: auto; }
      table { width: 100%; border-collapse: collapse; font-size: 14px; }
      th { text-align: left; font: 600 12px Inter, sans-serif; color: var(--muted); padding: 14px 12px; white-space: nowrap; }
      td { padding: 10px 12px; border-top: 1px solid var(--line); vertical-align: middle; line-height: 1.5; }
      .num { text-align: right; font-variant-numeric: tabular-nums; }
      .small { font-size: 12px; white-space: nowrap; }
      .admin { color: var(--accent-text); font-weight: 600; }
      .tag { background: var(--surface-2); color: var(--muted); border-radius: 6px; padding: 2px 6px; font-size: 11px; margin-left: 4px; }
      .acts { display: flex; gap: 14px; }
      .link { background: none; border: 0; padding: 0; min-height: 44px; color: var(--text); font: 600 13px Inter, sans-serif; cursor: pointer; }
      .link:hover { text-decoration: underline; }
      .danger { color: var(--danger); }
      .empty { padding: 20px; margin: 0; }
      .pager { display: flex; justify-content: center; align-items: center; gap: 16px; flex-wrap: wrap; margin-top: 18px; }
      .form { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
      .form label { display: flex; flex-direction: column; justify-content: flex-end; gap: 6px; font: 500 13px Inter, sans-serif; color: var(--muted); }
      .wide { grid-column: 1 / -1; }
      .form .error { margin: 0; }
      fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
      legend { padding: 0; margin-bottom: 8px; font: 500 13px Inter, sans-serif; color: var(--muted); }
      .end { display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; margin-top: 8px; }
      .red { background: var(--danger); color: var(--surface); }
      @media (max-width: 600px) { .form { grid-template-columns: 1fr; } }
    `,
  ],
})
export class AdminUsers {
  private api = inject(AdminCrud);
  private auth = inject(Auth);
  private requestId = 0;
  private readonly pageSize = 20;

  readonly levels = ['beginner', 'intermediate', 'advanced'];
  readonly sports = SPORTS;
  readonly levelLabel = levelLabel;
  readonly me = computed(() => this.auth.user()?.id);

  filters: { q: string; data: DataSource; role: string; sort: string } = { q: '', data: 'real', role: '', sort: 'recent' };

  items = signal<Account[]>([]);
  total = signal(0);
  page = signal(1);
  pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));
  loading = signal(false);
  busy = signal(false);
  error = signal('');
  notice = signal('');

  form = signal<AccountForm | null>(null);
  editing = signal<Account | null>(null);     // null = creation
  target = signal<Account | null>(null);      // compte a supprimer
  formError = signal('');

  constructor() {
    this.load();
  }

  reload(): void {
    this.page.set(1);
    this.notice.set('');
    this.load();
  }

  go(delta: number): void {
    this.page.update((p) => p + delta);
    this.load();
  }

  edit(u: Account | null): void {
    this.editing.set(u);
    this.formError.set('');
    this.form.set({
      email: u?.email ?? '', name: u?.name ?? '', role: u?.role ?? 'user', level: u?.level ?? null,
      preferred_sports: (u?.preferred_sports ?? []).filter((s) => SPORTS.includes(s)), password: '',
    });
  }

  toggleSport(f: AccountForm, sport: string): void {
    f.preferred_sports = f.preferred_sports.includes(sport)
      ? f.preferred_sports.filter((s) => s !== sport)
      : [...f.preferred_sports, sport];
  }

  valid(f: AccountForm): boolean {
    const length = (f.password ?? '').length;
    return f.email.includes('@') && (length >= 8 || (length === 0 && this.editing() !== null));
  }

  save(): void {
    const f = this.form();
    if (!f || this.busy() || !this.valid(f)) return;
    const editing = this.editing();
    this.busy.set(true);
    this.formError.set('');
    this.api.saveAccount(editing?.id ?? null, { ...f, password: f.password || null }).subscribe({
      next: (u) => {
        this.form.set(null);
        if (u.id === this.me()) this.auth.loadUser();        // met a jour le nom affiche en haut
        this.done(`Compte ${u.email} ${editing ? 'modifié' : 'créé'}.`);
      },
      error: (e) => this.failInModal(e),
    });
  }

  askDelete(u: Account): void {
    this.formError.set('');
    this.target.set(u);
  }

  remove(u: Account): void {
    this.busy.set(true);
    this.api.deleteAccount(u.id).subscribe({
      next: (r) => {
        this.target.set(null);
        this.done(`Compte ${u.email} supprimé, avec ${r.interactions_deleted} interaction(s).`);
      },
      error: (e) => this.failInModal(e),
    });
  }

  private done(message: string): void {
    this.busy.set(false);
    this.notice.set(message);
    this.load();
  }

  private failInModal(e: Parameters<typeof errorText>[0]): void {
    this.busy.set(false);
    this.formError.set(errorText(e));
  }

  private load(): void {
    const id = ++this.requestId;
    this.loading.set(true);
    this.error.set('');
    this.api.accounts({ ...this.filters, page: this.page(), page_size: this.pageSize }).subscribe({
      next: (d) => {
        if (id !== this.requestId) return;
        this.items.set(d.items);
        this.total.set(d.total);
        this.loading.set(false);
        if (this.page() > this.pages()) {          // la derniere ligne de la page vient d'etre supprimee
          this.page.set(this.pages());
          this.load();
        }
      },
      error: (e) => {
        if (id !== this.requestId) return;
        this.loading.set(false);
        this.error.set(errorText(e));
      },
    });
  }
}