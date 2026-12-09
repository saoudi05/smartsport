import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { Api } from './api';
import { Auth } from './auth';
import { token } from './session';

/** Reserve les pages /admin aux comptes admin (le role vient du serveur). */
export const adminGuard: CanActivateFn = () => {
  const router = inject(Router);
  if (!token()) return router.createUrlTree(['/login']);

  const auth = inject(Auth);
  if (auth.user()) {
    return auth.isAdmin() ? true : router.createUrlTree(['/']);
  }
  return inject(Api).me().pipe(
    map((u) => (u.role === 'admin' ? true : router.createUrlTree(['/']))),
    catchError(() => of(router.createUrlTree(['/login']))),
  );
};