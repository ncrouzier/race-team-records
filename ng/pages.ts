import { Type } from '@angular/core';

// The pages moved to Angular, by the name their <ng-page page="..."> gives in
// public/js/routes/appRoutes.js. import() keeps each one a file of its own,
// downloaded when the page is first opened.
export const PAGES: Record<string, () => Promise<Type<unknown>>> = {
    'race-types': () => import('./pages/race-types/race-types-page').then(m => m.RaceTypesPage),
    'contact': () => import('./pages/contact/contact-page').then(m => m.ContactPage),
    'gallery': () => import('./pages/gallery/gallery-page').then(m => m.GalleryPage),
    'login': () => import('./pages/account/login-page').then(m => m.LoginPage),
    'signup': () => import('./pages/account/signup-page').then(m => m.SignupPage),
    'forgot-password': () => import('./pages/account/forgot-password-page').then(m => m.ForgotPasswordPage),
    'reset-password': () => import('./pages/account/reset-password-page').then(m => m.ResetPasswordPage),
    'email-login': () => import('./pages/account/email-login-page').then(m => m.EmailLoginPage),
    'magic-login': () => import('./pages/account/magic-login-page').then(m => m.MagicLoginPage),
    'profile': () => import('./pages/account/profile-page').then(m => m.ProfilePage),
    'volunteer-jobs': () => import('./pages/volunteer/volunteer-jobs-page').then(m => m.VolunteerJobsPage),
    'volunteer-submissions': () => import('./pages/volunteer/volunteer-submissions-page').then(m => m.VolunteerSubmissionsPage)
};
