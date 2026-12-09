import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { setToken, token } from './session';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const current = token();
  const request = current ? req.clone({ setHeaders: { Authorization: `Bearer ${current}` } }) : req;

  return next(request).pipe(
    catchError((err) => {
      // token expire ou invalide : retour a la page de connexion
      if (err.status === 401 && current) {
        setToken(null);
        router.navigateByUrl('/login');
      }
      return throwError(() => err);
    }),
  );
};