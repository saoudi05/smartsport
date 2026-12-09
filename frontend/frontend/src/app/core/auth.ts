import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';

import { Api } from './api';
import { User } from './models';
import { setToken, token } from './session';

@Injectable({ providedIn: 'root' })
export class Auth {
  private api = inject(Api);
  private router = inject(Router);

  readonly user = signal<User | null>(null);
  readonly isLoggedIn = computed(() => !!token());
  readonly isAdmin = computed(() => this.user()?.role === 'admin');

  constructor() {
    if (token()) {
      this.loadUser();
    }
  }

  loadUser(): void {
    this.api.me().subscribe({ next: (u) => this.user.set(u), error: () => {} });
  }

  login(email: string, password: string) {
    return this.api.login(email, password).pipe(
      tap((res) => {
        setToken(res.access_token);
        this.loadUser();
      }),
    );
  }

  logout(): void {
    setToken(null);
    this.user.set(null);
    this.router.navigateByUrl('/login');
  }
}