import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { token } from './session';

export const authGuard: CanActivateFn = () =>
  token() ? true : inject(Router).createUrlTree(['/login']);