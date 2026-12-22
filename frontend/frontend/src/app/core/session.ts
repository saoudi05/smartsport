import { signal } from '@angular/core';

const KEY = 'smartsport_token';

/**
 * Le token est garde dans sessionStorage : chaque onglet du navigateur a sa propre connexion
 * (admin dans un onglet, utilisateur dans un autre). Il survit a l'actualisation de la page
 * et disparait quand on ferme l'onglet. localStorage, lui, est commun a tous les onglets.
 */
localStorage.removeItem(KEY); // ancien token partage, plus utilise

/** Token JWT partage par toute l'application (garde, intercepteur, services). */
export const token = signal<string | null>(sessionStorage.getItem(KEY));

export function setToken(value: string | null): void {
  if (value) {
    sessionStorage.setItem(KEY, value);
  } else {
    sessionStorage.removeItem(KEY);
  }
  token.set(value);
}