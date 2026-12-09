import { Component, inject, signal } from '@angular/core';

import { Api } from '../../core/api';
import { ImportResult } from '../../core/models';

const SAMPLE = {
  interactions: [
    { user_email: 'sara@gmail.com', content_id: 1, type: 'click', created_at: '2026-11-20T10:00:00Z' },
    { user_email: 'sara@gmail.com', content_id: 1, type: 'view', watch_percent: 70, created_at: '2026-11-20T10:05:00Z' },
    { user_email: 'sara@gmail.com', content_id: 1, type: 'rating', value: 5, created_at: '2026-11-20T10:06:00Z' },
    { user_email: 'sara@gmail.com', content_id: 2, type: 'favorite', created_at: '2026-11-20T11:00:00Z' },
  ],
  events: [
    {
      user_email: 'sara@gmail.com', event_id: '11111111-1111-4111-8111-111111111111',
      session_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sequence: 1, content_id: 1,
      event_type: 'heartbeat', occurred_at: '2026-11-20T10:01:00Z', position_seconds: 10,
      payload: { from_seconds: 0, to_seconds: 10 },
    },
  ],
};

@Component({
  selector: 'app-admin-import',
  template: `
    <span class="eyebrow">ADMINISTRATION</span>
    <h1>Import JSON</h1>
    <p class="muted lead">
      Importe des interactions (clics, vues, favoris, notes) et des événements de lecture depuis un fichier JSON.
      Les utilisateurs inconnus sont créés automatiquement. Un même fichier peut être réimporté sans doublons.
    </p>

    <div class="panel box">
      <label class="file" for="file">
        <span class="btn">Choisir un fichier .json</span>
        <input id="file" type="file" accept="application/json,.json" (change)="pick($event)" />
      </label>
      @if (fileName()) {
        <p><strong>{{ fileName() }}</strong> — {{ nInteractions() }} interaction(s), {{ nEvents() }} événement(s)</p>
      }
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      <button class="btn" [disabled]="!body() || loading()" (click)="send()">{{ loading() ? 'Import…' : 'Importer' }}</button>
    </div>

    @if (result(); as r) {
      <div class="panel box" role="status">
        <h2>Résultat</h2>
        <ul>
          <li>{{ r.interactions_added }} interaction(s) ajoutée(s)</li>
          <li>{{ r.events_added }} événement(s) ajouté(s), {{ r.events_skipped }} ignoré(s)</li>
          <li>{{ r.created_users }} utilisateur(s) créé(s)</li>
          <li>{{ r.skipped_total }} ligne(s) ignorée(s)</li>
        </ul>
        @if (r.skipped.length) {
          <p class="muted">Premières lignes ignorées :</p>
          <ul>@for (s of r.skipped; track s.index) { <li>ligne {{ s.index + 1 }} : {{ reason(s.reason) }}</li> }</ul>
        }
      </div>
    }

    <div class="panel box">
      <div class="row"><h2>Format attendu</h2><button class="btn ghost" (click)="download()">Télécharger un exemple</button></div>
      <p class="muted">Types d'interaction : <code>click</code>, <code>view</code>, <code>complete</code>, <code>favorite</code>, <code>rating</code> (valeur 1 à 5).
        Les comptes dont l'email se termine par <code>&#64;synth-smartsport.com</code> sont traités comme synthétiques.</p>
      <pre>{{ sample }}</pre>
    </div>
  `,
  styles: [
    `
      h1 { font-size: 56px; }
      .lead { max-width: 720px; line-height: 1.5; }
      .box { padding: 22px; margin-top: 18px; display: flex; flex-direction: column; gap: 12px; align-items: flex-start; }
      .box h2 { font-size: 28px; }
      .file input { position: absolute; width: 1px; height: 1px; opacity: 0; }
      .file:focus-within .btn { outline: 2px solid var(--accent-text); outline-offset: 2px; }
      .file .btn { cursor: pointer; }
      .row { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; flex-wrap: wrap; }
      pre { background: var(--surface-2); padding: 16px; border-radius: 12px; overflow-x: auto; font-size: 12px; line-height: 1.5; width: 100%; margin: 0; }
      code { background: var(--surface-2); padding: 1px 6px; border-radius: 6px; }
      ul { margin: 0; padding-left: 20px; line-height: 1.7; }
    `,
  ],
})
export class AdminImport {
  private api = inject(Api);

  readonly sample = JSON.stringify(SAMPLE, null, 2);
  fileName = signal('');
  body = signal<{ interactions?: unknown[]; events?: unknown[] } | null>(null);
  nInteractions = signal(0);
  nEvents = signal(0);
  error = signal('');
  loading = signal(false);
  result = signal<ImportResult | null>(null);

  pick(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    this.result.set(null);
    this.error.set('');
    this.body.set(null);
    if (!file) return;
    this.fileName.set(file.name);
    file.text().then((text) => {
      try {
        const parsed = JSON.parse(text);
        const interactions = Array.isArray(parsed.interactions) ? parsed.interactions : [];
        const events = Array.isArray(parsed.events) ? parsed.events : [];
        if (!interactions.length && !events.length) {
          this.error.set('Le fichier doit contenir "interactions" et/ou "events" (listes non vides).');
          return;
        }
        if (interactions.length > 50000 || events.length > 50000) {
          this.error.set('Maximum 50 000 interactions et 50 000 événements par fichier.');
          return;
        }
        this.nInteractions.set(interactions.length);
        this.nEvents.set(events.length);
        this.body.set({ interactions, events });
      } catch {
        this.error.set("Ce fichier n'est pas un JSON valide.");
      }
    });
  }

  send(): void {
    const body = this.body();
    if (!body) return;
    this.loading.set(true);
    this.api.importInteractions(body).subscribe({
      next: (r) => {
        this.result.set(r);
        this.loading.set(false);
      },
      error: (e) => {
        this.error.set(e.status === 422 ? 'Format invalide : vérifie les champs (voir l’exemple).' : "L'import a échoué.");
        this.loading.set(false);
      },
    });
  }

  download(): void {
    const url = URL.createObjectURL(new Blob([this.sample], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'smartsport-import-exemple.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  reason(code: string): string {
    switch (code) {
      case 'content_not_found': return "ce contenu n'existe pas";
      case 'rating_must_be_1_to_5': return 'la note doit être entre 1 et 5';
      case 'duplicate': return 'déjà importée';
      default: return code;
    }
  }
}