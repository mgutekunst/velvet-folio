import { Routes } from '@angular/router';
import { Dashboard } from './dashboard/dashboard';

export const routes: Routes = [
  { path: '', component: Dashboard },
  {
    path: 'library',
    loadComponent: () => import('./library/library').then((module) => module.Library),
  },
  {
    path: 'books/new',
    loadComponent: () => import('./books/add-book/add-book').then((module) => module.AddBook),
  },
  {
    path: 'books/:id/reading',
    loadComponent: () =>
      import('./books/update-reading/update-reading').then((module) => module.UpdateReading),
  },
  { path: '**', redirectTo: '' },
];
