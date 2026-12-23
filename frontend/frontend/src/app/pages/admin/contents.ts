import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AdminContent, AdminCrud, ContentForm, errorText } from '../../core/admin-crud';
import { SPORTS, contentDuration, levelLabel, sportColor, typeLabel } from '../../shared/format';
import { Modal } from '../../shared/modal';

const EMPTY: ContentForm = {
  type: 'video', title: '', description: '', sport: 'Fitness', level: 'beginner', duration_min: null,
  category: '', tags: [], video_url: '', thumbnail_url: '', language: 'fr', is_published: true,
};

@Component({
  selector: 'app-admin-contents',
  imports: [FormsModule, RouterLink, Modal],
  template: `
    <span class="eyebrow">ADMINISTRATION</span>
    <div class="head">
      <h1>Contenus</h1>
      <button class="btn" (click)="edit(null)">Ajouter un contenu</button>
    </div>

    <form class="filters" (ngSubmit)="reload()">
      <input class="input q" name="q" placeholder="Titre ou numéro" aria-label="Rechercher par titre ou numéro" [(ngModel)]="filters.q" />
      <select class="input" name="type" aria-label="Type" [(ngModel)]="filters.type" (ngModelChange)="reload()">
        <option value="">Tous les types</option>
        @for (t of types; track t) { <option [value]="t">{{ typeLabel(t) }}</option> }
      </select>
      <select class="input" name="sport" aria-label="Sport" [(ngModel)]="filters.sport" (ngModelChange)="reload()">
        <option value="">Tous les sports</option>
        @for (s of sports; track s) { <option [value]="s">{{ s }}</option> }
      </select>
      <select class="input" name="state" aria-label="État" [(ngModel)]="filters.state" (ngModelChange)="reload()">
        <option value="">Publiés et masqués</option>
        <option value="published">Publiés</option>
        <option value="hidden">Masqués</option>
      </select>
      <button class="btn ghost" type="submit">Rechercher</button>
    </form>

    @if (notice()) { <p class="notice" role="status">{{ notice() }}</p> }
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

    <div class="panel scroll">
      <table>
        <thead>
          <tr><th>N°</th><th>Contenu</th><th>Type</th><th>Sport · niveau</th><th class="num">Interactions</th><th>État</th><th>Actions</th></tr>
        </thead>
        <tbody>
          @for (c of items(); track c.id) {
            <tr>
              <td class="muted">{{ c.id }}</td>
              <td>
                <div class="title">
                  @if (c.thumbnail_url) { <img [src]="c.thumbnail_url" alt="" loading="lazy" /> }
                  @else { <span class="ph" [style.background]="color(c.sport)">{{ c.sport[0] }}</span> }
                  @if (c.is_published) { <a [routerLink]="['/content', c.id]">{{ c.title }}</a> } @else { <span>{{ c.title }}</span> }
                </div>
              </td>
              <td>{{ typeLabel(c.type) }}<br /><span class="muted small">{{ duration(c) }}</span></td>
              <td>{{ c.sport }}<br /><span class="muted small">{{ levelLabel(c.level) }}</span></td>
              <td class="num">{{ c.interactions }}</td>
              <td><span class="state" [class.off]="!c.is_published">{{ c.is_published ? 'Publié' : 'Masqué' }}</span></td>
              <td>
                <div class="acts">
                  <button class="link" [attr.aria-label]="'Modifier ' + c.title" (click)="edit(c)">Modifier</button>
                  <button class="link" [disabled]="busy()" [attr.aria-label]="(c.is_published ? 'Masquer ' : 'Publier ') + c.title" (click)="togglePublish(c)">{{ c.is_published ? 'Masquer' : 'Publier' }}</button>
                  <button class="link danger" [attr.aria-label]="'Supprimer ' + c.title" (click)="askDelete(c)">Supprimer</button>
                </div>
              </td>
            </tr>
          }
        </tbody>
      </table>
      @if (!items().length) { <p class="muted empty">{{ loading() ? 'Chargement…' : 'Aucun contenu pour ces filtres.' }}</p> }
    </div>

    <div class="pager">
      <button class="btn ghost" [disabled]="page() <= 1" (click)="go(-1)">← Précédent</button>
      <span class="muted">Page {{ page() }} / {{ pages() }} · {{ total() }} contenu(s)</span>
      <button class="btn ghost" [disabled]="page() >= pages()" (click)="go(1)">Suivant →</button>
    </div>

    @if (form(); as f) {
      <app-modal [heading]="editing() ? 'Modifier le contenu' : 'Ajouter un contenu'" (closed)="form.set(null)">
        <form class="form" (ngSubmit)="save()">
          <label>Type
            <select class="input" name="type" [(ngModel)]="f.type">
              @for (t of types; track t) { <option [value]="t">{{ typeLabel(t) }}</option> }
            </select>
          </label>
          <label>Langue
            <select class="input" name="language" [(ngModel)]="f.language">
              <option value="fr">Français</option><option value="en">Anglais</option><option value="ar">Arabe</option>
            </select>
          </label>

          @if (f.type === 'video' || f.video_url) {
            <div class="wide yt">
              <label>Lien YouTube
                <input class="input" name="video_url" placeholder="https://www.youtube.com/watch?v=…" [(ngModel)]="f.video_url" />
              </label>
              <button type="button" class="btn ghost" [disabled]="!f.video_url.trim() || checking()" (click)="checkVideo(f)">{{ checking() ? 'Vérification…' : 'Vérifier le lien' }}</button>
            </div>
            @if (videoNote()) { <p class="wide note" role="status">{{ videoNote() }}</p> }
          }

          <label class="wide">Titre
            <input class="input" name="title" required minlength="3" maxlength="255" [(ngModel)]="f.title" />
          </label>
          <label>Sport
            <select class="input" name="sport" [(ngModel)]="f.sport">
              @for (s of sports; track s) { <option [value]="s">{{ s }}</option> }
            </select>
          </label>
          <label>Niveau
            <select class="input" name="level" [(ngModel)]="f.level">
              @for (l of levels; track l) { <option [value]="l">{{ levelLabel(l) }}</option> }
            </select>
          </label>
          <label>{{ f.type === 'program' ? "Durée d'une séance (minutes)" : 'Durée (minutes)' }}
            <input class="input" type="number" name="duration" required min="0.1" max="600" step="any" [(ngModel)]="f.duration_min" />
          </label>
          <label>Catégorie (facultatif)
            <input class="input" name="category" maxlength="80" [(ngModel)]="f.category" />
          </label>
          <label class="wide">{{ f.type === 'program' ? 'Plan du programme (semaines et séances)' : f.type === 'article' ? "Texte de l'article" : 'Description' }}
            <textarea class="input" name="description" rows="7" maxlength="20000" [(ngModel)]="f.description"></textarea>
          </label>
          <label class="wide">Mots-clés, séparés par des virgules (facultatif)
            <input class="input" name="tags" [(ngModel)]="tagText" />
          </label>
          <label class="wide">Adresse de l'image (facultatif)
            <input class="input" name="thumb" placeholder="https://…" [(ngModel)]="f.thumbnail_url" />
          </label>
          <label class="wide check"><input type="checkbox" name="pub" [(ngModel)]="f.is_published" /> Publier : visible par les utilisateurs</label>

          @if (formError()) { <p class="wide error" role="alert">{{ formError() }}</p> }
          <div class="wide end">
            <button type="button" class="btn ghost" (click)="form.set(null)">Annuler</button>
            <button type="submit" class="btn" [disabled]="busy() || f.title.trim().length < 3 || !f.duration_min">{{ busy() ? 'Enregistrement…' : 'Enregistrer' }}</button>
          </div>
        </form>
      </app-modal>
    }

    @if (target(); as t) {
      <app-modal heading="Supprimer ce contenu ?" (closed)="target.set(null)">
        <p><strong>{{ t.title }}</strong></p>
        <p>
          @if (t.interactions) { Ses {{ t.interactions }} interaction(s), avec les favoris, notes et événements de lecture, seront supprimées aussi. }
          La suppression est définitive.
        </p>
        @if (t.is_published) { <p class="muted">Pour le retirer du catalogue sans perdre ces données, choisis « Masquer ».</p> }
        @if (formError()) { <p class="error" role="alert">{{ formError() }}</p> }
        <div class="end">
          <button class="btn ghost" (click)="target.set(null)">Annuler</button>
          @if (t.is_published) { <button class="btn ghost" [disabled]="busy()" (click)="togglePublish(t)">Masquer</button> }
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
      .filters .input { width: auto; flex: 0 1 180px; }
      .filters .q { flex: 1 1 220px; }
      .notice { background: var(--surface-2); border-left: 4px solid var(--accent-text); padding: 10px 14px; border-radius: 8px; }
      .scroll { overflow-x: auto; }
      table { width: 100%; border-collapse: collapse; font-size: 14px; }
      th { text-align: left; font: 600 12px Inter, sans-serif; color: var(--muted); padding: 14px 12px; white-space: nowrap; }
      td { padding: 10px 12px; border-top: 1px solid var(--line); vertical-align: middle; }
      .num { text-align: right; font-variant-numeric: tabular-nums; }
      .small { font-size: 12px; }
      .title { display: flex; align-items: center; gap: 12px; min-width: 240px; font-weight: 600; }
      .title a:hover { color: var(--accent-text); }
      .title img, .ph { width: 72px; height: 42px; border-radius: 8px; object-fit: cover; flex: none; }
      .ph { display: flex; align-items: center; justify-content: center; color: #0B1020; font: 700 22px 'Barlow Condensed', sans-serif; }
      .state { white-space: nowrap; color: var(--accent-text); font-weight: 600; }
      .state.off { color: var(--muted); font-weight: 500; }
      .acts { display: flex; gap: 14px; }
      .link { background: none; border: 0; padding: 0; min-height: 44px; color: var(--text); font: 600 13px Inter, sans-serif; cursor: pointer; }
      .link:hover { text-decoration: underline; }
      .danger { color: var(--danger); }
      .empty { padding: 20px; margin: 0; }
      .pager { display: flex; justify-content: center; align-items: center; gap: 16px; flex-wrap: wrap; margin-top: 18px; }
      .form { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
      .form label { display: flex; flex-direction: column; gap: 6px; font: 500 13px Inter, sans-serif; color: var(--muted); }
      .wide { grid-column: 1 / -1; }
      .form .error, .note { margin: 0; }
      .note { font-size: 13px; }
      .yt { display: flex; align-items: flex-end; gap: 10px; }
      .yt label { flex: 1; min-width: 0; }
      .yt .btn { flex: none; }
      textarea.input { padding: 12px 14px; line-height: 1.5; resize: vertical; }
      .form .check { flex-direction: row; align-items: center; color: var(--text); font-size: 14px; min-height: 44px; }
      .check input { width: 18px; height: 18px; accent-color: var(--accent-text); }
      .end { display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; margin-top: 8px; }
      .red { background: var(--danger); color: var(--surface); }
      @media (max-width: 600px) { .form { grid-template-columns: 1fr; } .yt { flex-direction: column; align-items: stretch; } }
    `,
  ],
})
export class AdminContents {
  private api = inject(AdminCrud);
  private requestId = 0;
  private readonly pageSize = 20;

  readonly types = ['video', 'exercise', 'program', 'article'];
  readonly levels = ['beginner', 'intermediate', 'advanced'];
  readonly sports = SPORTS;
  readonly typeLabel = typeLabel;
  readonly levelLabel = levelLabel;
  readonly color = sportColor;
  readonly duration = contentDuration;

  filters = { q: '', type: '', sport: '', state: '' };
  tagText = '';

  items = signal<AdminContent[]>([]);
  total = signal(0);
  page = signal(1);
  pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));
  loading = signal(false);
  busy = signal(false);
  error = signal('');
  notice = signal('');

  form = signal<ContentForm | null>(null);
  editing = signal<AdminContent | null>(null);     // null = creation
  target = signal<AdminContent | null>(null);      // contenu a supprimer
  formError = signal('');
  checking = signal(false);
  videoNote = signal('');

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

  edit(c: AdminContent | null): void {
    this.editing.set(c);
    this.formError.set('');
    this.videoNote.set('');
    this.tagText = c ? c.tags.join(', ') : '';
    this.form.set(c
      ? {
          type: c.type, title: c.title, description: c.description, sport: c.sport, level: c.level,
          duration_min: c.duration_sec ? Math.round(c.duration_sec / 6) / 10 : null, category: c.category ?? '',
          tags: c.tags, video_url: c.video_url ?? '', thumbnail_url: c.thumbnail_url ?? '',
          language: c.language, is_published: c.is_published,
        }
      : { ...EMPTY });
  }

  /** Demande a YouTube le titre et l'image ; remplit seulement les champs vides. */
  checkVideo(f: ContentForm): void {
    this.checking.set(true);
    this.videoNote.set('');
    this.formError.set('');
    this.api.youtube(f.video_url.trim(), this.editing()?.id ?? null).subscribe({
      next: (info) => {
        this.checking.set(false);
        f.video_url = info.video_url;
        f.title ||= info.title;
        f.thumbnail_url = info.thumbnail_url;
        if (info.duration_sec) f.duration_min ||= Math.round(info.duration_sec / 6) / 10;
        this.videoNote.set(f.duration_min ? `Vidéo trouvée : ${info.title}` : `Vidéo trouvée : ${info.title}. Indique sa durée en minutes.`);
      },
      error: (e) => {
        this.checking.set(false);
        this.formError.set(errorText(e));
      },
    });
  }

  save(): void {
    const f = this.form();
    if (!f || this.busy()) return;
    const editing = this.editing();
    const body = { ...f, tags: this.tagText.split(',').map((t) => t.trim()).filter(Boolean) };
    this.busy.set(true);
    this.formError.set('');
    this.api.saveContent(editing?.id ?? null, body).subscribe({
      next: (c) => {
        this.form.set(null);
        this.done(`« ${c.title} » ${editing ? 'modifié' : 'ajouté'} (n° ${c.id}).`);
      },
      error: (e) => this.failInModal(e),
    });
  }

  togglePublish(c: AdminContent): void {
    this.busy.set(true);
    this.api.publish(c.id, !c.is_published).subscribe({
      next: () => {
        this.target.set(null);
        this.done(`« ${c.title} » est maintenant ${c.is_published ? 'masqué' : 'publié'}.`);
      },
      error: (e) => {
        this.busy.set(false);
        this.target.set(null);
        this.error.set(errorText(e));
      },
    });
  }

  askDelete(c: AdminContent): void {
    this.formError.set('');
    this.target.set(c);
  }

  remove(c: AdminContent): void {
    this.busy.set(true);
    this.api.deleteContent(c.id).subscribe({
      next: (r) => {
        this.target.set(null);
        this.done(`« ${c.title} » supprimé, avec ${r.interactions_deleted} interaction(s).`);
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
    this.api.contents({ ...this.filters, page: this.page(), page_size: this.pageSize }).subscribe({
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