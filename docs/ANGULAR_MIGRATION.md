# Moving the site from AngularJS to Angular

AngularJS no longer gets security fixes. The site moves to Angular one page at
a time, with both running side by side, and must **look and work the same**
throughout. This document says how it works, how to move a page, what is done
and what is left. Keep it up to date with every page.

**Status (December 23, 2026):** pilot done. 1 page moved (Race Types), on the
branch `feature/angular-pilot`. Next: decide whether to go on (see
[Pilot results](#pilot-results)).

## How the two run together

AngularJS still owns the site: the menus, the addresses, who is logged in. A
moved page is only a different content for its address:

```js
}).state('/racetypes', {
    url: "/racetypes",
    template: '<ng-page page="race-types"></ng-page>'
```

`<ng-page>` downloads Angular the first time such a page is opened, has it draw
the page inside, and removes it when the visitor leaves. Every other page works
exactly as before and never downloads Angular.

| Where | What |
|---|---|
| `public/js/directives/ngPageDirective.js` | `<ng-page>`, and `site`: everything Angular uses of AngularJS |
| `ng/site/site.ts` | The same `site`, described for TypeScript. The two must agree |
| `ng/main.ts` | Starts Angular once per visit, and draws and removes pages |
| `ng/pages.ts` | The list of moved pages. Each is a file downloaded on its own |
| `ng/site/api.ts` | Requests to `/api` |
| `ng/shared/` | What several pages use: dialogs, the searchable list |
| `ng/pages/<page>/` | One folder per page |
| `angular.json`, `ng/tsconfig.json` | The build. Output: `public/dist/ng/` (not in git) |

### Decisions, and why

- **No router bridge.** The usual way (`@angular/upgrade` with
  `@uirouter/angular-hybrid`, which does support Angular 22) starts both
  frameworks on every page and changes how AngularJS itself starts. Here
  AngularJS is untouched and pages that have not moved stay as fast. The price:
  an Angular page cannot contain an AngularJS directive, or the reverse. A page
  moves whole, after the shared parts it needs.
- **Requests go through AngularJS's `$http`.** Its interceptors keep the admin
  menu's counts and the cached race and member data right, and the loading bar
  sees every request. At the end only `ng/site/api.ts` changes.
- **No zone.js.** Angular redraws when a signal changes, so keep what a
  template shows in signals (or reactive forms), never in plain fields changed
  later by a promise.
- **`preserveWhitespaces` is on.** Angular normally drops the blank space
  between elements; AngularJS keeps it, and buttons and labels would move by a
  few pixels.
- **Same markup, same classes, Bootstrap 3.** The site's styles then apply as
  they are. No component styles; `docs/STYLE_GUIDE.md` still rules.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | As before, and now rebuilds the Angular pages on change too |
| `npm run build:ng` | Builds the Angular pages, and checks their types |
| `npm run build` | Everything. The Docker image and CI already run this one |

After pulling this for the first time: `npm install`, then restart `npm run dev`.

## Moving a page

1. **Picture it first, still in AngularJS.** `pages.spec.js` has the page
   itself: add its dialogs, open lists and error states (see "race type
   dialogs"). Run `npm run test:browser:update` before changing anything.
2. **Look for what it shares** (table below). Move the shared part first.
3. **Write it** in `ng/pages/<page>/`, starting from the AngularJS view, and add
   it to `ng/pages.ts`. Keep the classes and the order of the elements.
4. **Switch its state** in `public/js/routes/appRoutes.js` to `<ng-page>`.
5. **Compare:** `npm run build && npm run test:browser`. The screenshots must be
   the same. Tests that look for `ng-click` need a button's name instead.
6. **Delete the AngularJS version** once nothing else uses it.
7. **Write it down here:** the page, and anything that changed.

To go back, revert that page's commit.

### AngularJS to Angular

| AngularJS | Angular here |
|---|---|
| `ng-if`, `ng-repeat`, `ng-switch` | `@if`, `@for`, `@switch` |
| `ng-show` / `ng-hide` | `[hidden]` |
| `$scope.x` | `signal()`, or `computed()` for what follows from others |
| `Restangular`, `$http` | `Api` (`ng/site/api.ts`) |
| `AuthService.isLoggedIn()` | `inject(USER)`, a signal |
| `NotificationService` | `inject(SITE).notify()` |
| `$uibModal`, `dialogs.confirm` | `Dialogs` (`ng/shared/dialogs.ts`) |
| `ui-select` | `<app-search-select>` (plain text lists so far) |
| `ng-model` in a form | Reactive forms |

### Traps

- `.gitignore` ignores every folder named `results`, except under `ng/`.
- Some `ui-select` lists only highlight what is typed and do not filter
  (no `| filter` in the view). `keepAll` does the same.
- AngularJS edit dialogs often edit the row itself, so a cancelled edit stayed
  on screen until a reload. Edit a copy.
- Someone with the site open during a deploy may ask for an Angular file that is
  gone. `<ng-page>` then offers to reload.

## Pilot results

The page chosen was Race Types: a list, a form in a dialog, a confirmation.

| Question | Answer |
|---|---|
| Do the two run together? | Yes, without a router bridge |
| Can it look the same? | Yes: page, dialogs and list, no difference beyond the tests' tolerance (20 pixels), on computer and phone |
| What does it cost to download? | 62 KB compressed: 48 for Angular, once, and 14 for the page (of which most is the forms library, shared with later pages) |
| Is it slower? | On a slow phone (4x slower processor, 1.6 Mbit/s), the first Angular page of a visit takes 1.1 s to open, later ones 0.2 s. Other pages: no change |
| Does the build still work? | Yes, from a clean install. Not tried: the Docker image itself |

What changed for the admins using it:

- Cancelling an edit now discards it. Before, the changed values stayed on
  screen until a reload.
- A save or removal that fails now says so, and the list stays as it was.
- The list and the dialog can be used from the keyboard, and Back closes an open
  dialog.

## What is left

"Effort" is the Claude Code effort level suggested for the work (`/effort`).

### Shared parts

| Part | Needed by | Effort |
|---|---|---|
| Date picker | Admin forms, filters, submissions | High: dates saved a day off are the classic mistake |
| Searchable list of members and races (photos, filters, several choices) | Most forms and filters | Medium |
| Tooltips, menus, paging | Most lists | Medium |
| Filters (`filters.js`, 1,400 lines: times, paces, ages, ranks) | Nearly every page | High: port with unit tests against the current results |
| Cached data (`DataCacheService`, `staleCache`) and `ResultsService`, `MembersService` | Members, results, stats | High |
| Charts and maps (`chartDirectives`, `otherDirectives`) | Stats, members | Medium |
| Text editor | Bios, hosted pages, applications | Medium |

### Pages, in the suggested order

| Batch | Pages | Effort |
|---|---|---|
| 1. Simple | Contact, Gallery, Log in, Sign up, Forgot and Reset password, Email and Magic login, Profile | Medium |
| 2. Admin lists | ~~Race Types~~ (done), Volunteer Jobs, Users, Activity Log, Email Log, Age-grading Tables, Corrections, Result and Volunteer submissions, Hosted Pages | Medium |
| 3. Larger admin | Race Series, Applications, Comp Race Forms, Banners, Report, Requirements | Medium |
| 4. Public reading | About age grading, Tools, Records (3), Series, Awards, Not a Cult | Medium |
| 5. Members | Member list, bio, stats, head to head, year in review, records, volunteer jobs | High |
| 6. Stats | Team, Volunteering, maps, Participation, Members, Progress map | High |
| 7. Results | By race, by result, race and result pages, the result form, Submit, Result extractor | High: the largest and most used, last |
| 8. The end | Home, menus, routes to Angular's router; remove AngularJS, bower and their libraries | High |
