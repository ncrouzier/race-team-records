import { Type } from '@angular/core';

// The pages moved to Angular, by the name their <ng-page page="..."> gives in
// public/js/routes/appRoutes.js. import() keeps each one a file of its own,
// downloaded when the page is first opened.
export const PAGES: Record<string, () => Promise<Type<unknown>>> = {
    'race-types': () => import('./pages/race-types/race-types-page').then(m => m.RaceTypesPage)
};
