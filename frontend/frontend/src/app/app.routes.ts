import { Routes } from '@angular/router';

import { adminGuard } from './core/admin.guard';
import { authGuard } from './core/auth.guard';
import { Explore } from './pages/explore';
import { Favorites } from './pages/favorites';
import { Home } from './pages/home';
import { Login } from './pages/login';
import { AdminAlgorithms } from './pages/admin/algorithms';
import { AdminImport } from './pages/admin/import';
import { AdminInteractions } from './pages/admin/interactions';
import { AdminPassages } from './pages/admin/passages';
import { Watch } from './pages/watch';

export const routes: Routes = [
  { path: 'login', component: Login },
  { path: '', component: Home, canActivate: [authGuard] },
  { path: 'explore', component: Explore, canActivate: [authGuard] },
  { path: 'content/:id', component: Watch, canActivate: [authGuard] },
  { path: 'favorites', component: Favorites, canActivate: [authGuard] },
  {
    path: 'admin',
    canActivate: [adminGuard],
    children: [
      { path: '', redirectTo: 'algorithms', pathMatch: 'full' },
      { path: 'algorithms', component: AdminAlgorithms },
      { path: 'interactions', component: AdminInteractions },
      { path: 'passages', component: AdminPassages },
      { path: 'import', component: AdminImport },
    ],
  },
  { path: '**', redirectTo: '' },
];