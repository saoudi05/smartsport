import { Component, ElementRef, afterNextRender, input, output, viewChild } from '@angular/core';

/** Fenetre modale : <dialog> natif (focus garde a l'interieur, touche Echap, fond inactif). */
@Component({
  selector: 'app-modal',
  template: `
    <dialog #box [attr.aria-label]="heading()" (cancel)="$event.preventDefault(); closed.emit()">
      <header>
        <h2>{{ heading() }}</h2>
        <button type="button" class="x" aria-label="Fermer" (click)="closed.emit()">✕</button>
      </header>
      <ng-content />
    </dialog>
  `,
  styles: [
    `
      dialog { width: min(720px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); overflow-y: auto; padding: 24px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); color: var(--text); }
      dialog::backdrop { background: rgba(11, 16, 32, .6); }
      header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 16px; }
      h2 { font-size: 32px; }
      .x { width: 44px; height: 44px; border: 0; border-radius: 12px; background: var(--surface-2); color: var(--text); font-size: 16px; cursor: pointer; }
    `,
  ],
})
export class Modal {
  heading = input.required<string>();
  closed = output<void>();
  private box = viewChild.required<ElementRef<HTMLDialogElement>>('box');

  constructor() {
    afterNextRender(() => this.box().nativeElement.showModal());
  }
}