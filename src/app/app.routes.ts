import { Routes } from '@angular/router';
import { accountGuard, sessionGuard, welcomeGuard } from './auth/auth.guards';
import { Dashboard } from './dashboard/dashboard';

export const routes: Routes = [
  { path: '', component: Dashboard, canActivate: [sessionGuard] },
  {
    path: 'library',
    canActivate: [sessionGuard],
    loadComponent: () => import('./library/library').then((module) => module.Library),
  },
  {
    path: 'books/new',
    canActivate: [sessionGuard],
    loadComponent: () => import('./books/add-book/add-book').then((module) => module.AddBook),
  },
  {
    path: 'books/:id/reading',
    canActivate: [sessionGuard],
    loadComponent: () =>
      import('./books/update-reading/update-reading').then((module) => module.UpdateReading),
    data: { formMode: 'reading' },
  },
  {
    path: 'books/:id/edit',
    canActivate: [sessionGuard],
    loadComponent: () =>
      import('./books/update-reading/update-reading').then((module) => module.UpdateReading),
    data: { formMode: 'edit' },
  },
  {
    path: 'welcome',
    canActivate: [welcomeGuard],
    loadComponent: () => import('./auth/profile/profile').then((module) => module.Profile),
  },
  {
    path: 'account',
    canActivate: [accountGuard],
    loadComponent: () => import('./auth/profile/profile').then((module) => module.Profile),
  },
  {
    path: 'impressum',
    loadComponent: () => import('./legal/impressum/impressum').then((module) => module.Impressum),
  },
  {
    path: 'datenschutz',
    loadComponent: () =>
      import('./legal/privacy-notice/privacy-notice').then((module) => module.PrivacyNotice),
  },
  { path: '**', redirectTo: '' },
];
