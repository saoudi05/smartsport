import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Guide d'utilisation : contenu statique (HTML + SCSS uniquement, aucune logique). */
@Component({
  selector: 'app-guide',
  imports: [RouterLink],
  templateUrl: './guide.html',
  styleUrl: './guide.scss',
})
export class Guide {}