import { signal } from '@angular/core';

const KEY = 'smartsport_token';

/** Token JWT partage par toute l'application (garde, intercepteur, services). */
export const token = signal<string | null>(localStorage.getItem(KEY));

export function setToken(value: string | null): void {
  if (value) {
    localStorage.setItem(KEY, value);
  } else {
    localStorage.removeItem(KEY);
  }
  token.set(value);
}