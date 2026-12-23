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
    'volunteer-submissions': () => import('./pages/volunteer/volunteer-submissions-page').then(m => m.VolunteerSubmissionsPage),
    'users': () => import('./pages/users/users-page').then(m => m.UsersPage),
    'activity-log': () => import('./pages/activity-log/activity-log-page').then(m => m.ActivityLogPage),
    'email-log': () => import('./pages/email-log/email-log-page').then(m => m.EmailLogPage),
    'age-grading-tables': () => import('./pages/age-grading-tables/age-grading-tables-page').then(m => m.AgeGradingTablesPage),
    'hosted-pages': () => import('./pages/hosted-pages/hosted-pages-page').then(m => m.HostedPagesPage),
    'corrections': () => import('./pages/corrections/corrections-page').then(m => m.CorrectionsPage),
    'result-submissions': () => import('./pages/result-submissions/result-submissions-page').then(m => m.ResultSubmissionsPage),
    'race-series': () => import('./pages/race-series/race-series-page').then(m => m.RaceSeriesPage),
    'one-race-series': () => import('./pages/race-series/one-race-series-page').then(m => m.OneRaceSeriesPage),
    'report': () => import('./pages/report/report-page').then(m => m.ReportPage),
    'requirements': () => import('./pages/requirements/requirements-page').then(m => m.RequirementsPage),
    'comp-race-forms': () => import('./pages/comp-race-forms/comp-race-forms-page').then(m => m.CompRaceFormsPage),
    'comp-race-form': () => import('./pages/comp-race-forms/comp-race-form-page').then(m => m.CompRaceFormPage),
    'applications': () => import('./pages/applications/applications-page').then(m => m.ApplicationsPage),
    'banners': () => import('./pages/banners/banners-page').then(m => m.BannersPage)
};
