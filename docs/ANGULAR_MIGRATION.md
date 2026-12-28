# The site in Angular

The site was written in AngularJS, which no longer gets security fixes. In December
2026 it moved to Angular, one page at a time, looking and working the same. **The
move is finished (December 24, 2026)**: 60 pages, then the menus, the Stats tabs,
the addresses and the login. AngularJS and its libraries are gone.

This document says how the site is built, how to add or change a page, the traps met,
and what changed for the people using each page.

## How it works

`views/index.ejs` is almost empty: the `<head>`, `<site-frame>`, and the start data
(`app/siteStart.js`: who is logged in, the version). `ng/main.ts` starts Angular,
which draws the frame, then the page for the address. Each page is a file of its own,
downloaded when first opened. If Angular cannot be loaded, the page says so
instead of staying blank (`#not-loaded`).

| Where | What |
|---|---|
| `ng/main.ts` | Starts Angular |
| `ng/pages.ts` | The list of pages |
| `ng/site/addresses.ts` | Every address: its page, who may open it, what it is for the menus and titles |
| `ng/pages/<page>/` | One folder per page |
| `ng/shared/` | What several pages use: see "Shared parts" |
| `ng/frame/` | Around the pages: menus, banner, birthdays, footer, Stats tabs and their swipe. `page-host.ts` draws the page |
| `ng/site/site.ts` | `SITE`: what a page may ask of the site (go to, notify, title, kept lists...) |
| `ng/site/the-site.ts` | `SITE`, done with the files next to it: `navigation`, `notices`, `titles`, `banner`, `analytics`, `waiting` (the admin menu's counts) |
| `ng/site/api.ts`, `requests.ts` | Requests to the server. Every answer's headers say what changed last, and how much waits for an admin |
| `ng/site/data/` | The lists this browser keeps (races, members...) and when to ask for them again |
| `app/`, `config/` | A few rules are shared with the server and imported by the pages: requirements, series, standings, corrections, submissions, places |
| `ng/styles/` | The styles shared by several components, in Sass (`docs/STYLE_GUIDE.md`): `_tokens`, `_mixins`, a file per look (buttons, tables, tabs...) and per area, and in `vendor/` what came from libraries |
| `angular.json`, `ng/tsconfig.json` | The build. Its `styles` list, in that order, makes `styles.css`. Output: `public/dist/ng/` (not in git) |

### The server's requests

One file per area, `app/<area>Routes.js`, split out of `app/routes.js` in December
2026. What is left there is what surrounds them: the setup, the contact message,
the weather and the page for any other address.

| File | What |
|---|---|
| `accountRoutes`, `userRoutes`, `activityLogRoutes` | Login, sign-up and one's own account; the admins' accounts list; the activity log |
| `memberRoutes`, `volunteerJobRoutes` | Members with their bio and photo; volunteer jobs |
| `resultRoutes`, `raceRoutes`, `raceInfosRoutes`, `raceTypeRoutes` | Results; races; the race list with its results; distances (editing one also updates the copy in its races, race series and results) |
| `statsRoutes`, `ageGradingRoutes`, `maintenanceRoutes` | Stats pages; age grading; what admins recalculate by address |
| `extractRoutes` | The result extractor, its bookmarklet, the parkrun check |
| `compRaceFormRoutes`, `teamApplicationRoutes`, `hostedPageRoutes` | Comp race forms; applications and their emails; hosted pages |
| `raceSeriesRoutes`, `bannerRoutes`, `correctionRoutes`... | Loaded by `server.js`, before `routes.js` |

What several of them use is next to them: `applicationRules`, `applicationEmails`,
`socialPreviews` (what a shared link shows), `pageFetch`, `text`.

- **Where a file is loaded matters.** `app/routes.js` starts with two `app.use`
  (the `X-...-Update` headers, the last active time) and ends with the page for
  any other address. A file taken out of it is loaded by it, at the same place.
  The files `server.js` loads before it do without those two.
- **`tests/routeAccess.test.js` lists who may call every request.** A new
  request, or another guard, must be written there too.
- **Testing one:** `tests/support/routes.js` starts the server's requests for a test, logged in as
  whoever it says.
- **A failing database must still be answered,** and as a failure, not a 200. Write
  the request as an `async` function: an error it throws is logged and answered 500
  (`app/asyncErrors.js`). In a chain of `.then`, return the promise, or its error is
  only logged and the page waits for ever. `tests/databaseDown.test.js` calls every
  request without a database and checks this.
- An id from an address may be anything: `mongoose.isValidObjectId` before `findById`,
  then 404.
- **Express 5** since December 2026. What differs from most examples for Express 4:
  - An address has no patterns: `'/{*path}'` is any address, and "png or webp" is
    two requests (`yearInReviewRoutes`).
  - Express answers 500 by itself when an `async` handler fails. `app/asyncErrors.js`
    still wraps them: it logs which request failed, and leaves alone an answer
    already on its way.
  - `server.js` keeps two habits of Express 4: `filters[name]=x` in an address is read
    as an object, and `req.body` is `{}` when nothing was sent.

### Decisions, and why

- **Lists are kept in the browser** (IndexedDB) and shown at once, even out of
  date, then replaced behind (`stale-cache.ts`). After an edit made in this browser,
  the next page waits for the new list. The database is the one AngularJS used, so
  nobody had to download everything again.
- **A page stays as it is while its filters or tab change**, though the address does:
  `query` in `addresses.ts` names them, and the page hears of it in
  `site.watchParams()`. Any other change draws it anew.
- **A click on a link to the page one is already on does nothing**, as before
  (`menu-link.ts`): filters stay. `[anew]` opens it afresh.
- **Titles, menus and Analytics go by the page's name** in `addresses.ts`, which is
  the address it had in AngularJS: past figures in Analytics still compare.
- **An address with a stray `%`** opens its page instead of failing (`ForgivingUrls`).
- **The result and race forms are opened with `ResultForms`**
  (`ng/pages/results/forms/result-forms.ts`): `editResult()`, `addResults()`,
  `addSubmitted()` and `editRace()` give what was saved, or undefined.
  The request or submission passed is shown above the form, whose tick boxes write
  in that object (`keepOpen`, `addPhotoLink`).
- **The form to suggest a correction** is opened with `CorrectionForm`
  (`ng/pages/corrections/correction-form.ts`), from a result and from Submit result.
- **Filters in the address.** A page writes them with `site.setParams()` and reads
  them again in `site.watchParams()`, which is told of every change but its own.
- **No zone.js.** Angular redraws when a signal changes, so keep what a
  template shows in signals (or reactive forms), never in plain fields changed
  later by a promise.
- **`preserveWhitespaces` is on.** Angular normally drops the blank space
  between elements, and buttons and labels would move by a few pixels.
- **Bootstrap 5 and the site's own classes.** What one component draws is styled in a
  `.scss` beside it, the rest in `ng/styles/`: `docs/STYLE_GUIDE.md` has the rules.
- **The libraries come from npm.** Most are built into the pages that import them (Chart.js, the
  parts of d3 the maps use). noUiSlider and TinyMCE are fetched as they are: `scripts/copy-libs.mjs`
  copies what the browser asks for to `public/dist/`; add a TinyMCE plugin there too.

### The forms with a page of their own

The forms people open from a link, without the menus, are a second small build:
`ng/forms/` makes `public/dist/forms/` (the `forms` project in `angular.json`). It has
none of the site's router, menus or lists, so that the page loads quickly.

- The server sends the page: the head, the header, a form that is closed, the footer
  (`views/compRaceForm.ejs`, `applyForm.ejs`). Where the form goes, `views/partials/form-start.ejs`
  puts the component's element, with a spinner until it is drawn, and the start data.
- `ng/forms/main.ts` starts the one component that is in the page. They read the start
  data with `inject(START)` (`start.ts`: its types).
- What is asked, checked and sent is plain TypeScript with unit tests
  (`sign-up-answers.ts`, `application-answers.ts`); fields are plain signals, without Angular's forms library.
- From the site they may import what brings little with it: `Api`, `event()`, the
  helpers for times. `SITE` has only `request` there.
- Look: Bootstrap as it comes (`bootstrap.scss`, only the parts used), not the site's
  version of it; `page.scss` for the page around; the rest beside the component.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | The site, rebuilt on every change |
| `npm run build:ng` | Builds the pages, then the forms with a page of their own, and checks their types |
| `npm run build` | Everything. The Docker image and CI run this one |
| `npm run prod` | Builds everything and runs the site as in production |
| `npm test` | Unit tests. Jest stays at 29 for now: Jest 30 brings packages with known security problems, and 30.5 cannot load `sanitize-html` (checked 2026-12-26) |
| `npm run test:browser` | Browser tests, with pictures (`tests/browser/README.md`) |
| `npm run lint` | Mistakes in the server's code, with anything it declares and never uses and any `var` (use `const`, or `let` if it changes), and in the pages (below) |

### What lint checks in the pages

What Angular recommends (`angular-eslint`), promises nobody waits for, and what a keyboard or a
screen reader needs: a click on something that is not a button or a link, a label without
its field, a picture without `alt`. The rules are in `eslint.config.mjs`.

What was already there on 2026-12-25 is counted per file in `eslint-suppressions.json`: 167 clickable
elements and 154 labels. Lint only fails on more of them. After fixing some, lint asks to
lower the counts: `npm run lint -- --prune-suppressions`, and commit the file. Never raise them:
use a `<button type="button">` or an `<a href>`, and `<label for="...">` with the field's `id`.

## Shared parts

In `ng/shared/`. Each file starts with an example.

| Part | File | In AngularJS |
|---|---|---|
| Dialogs, confirmations | `dialogs.ts` | `$uibModal`, `dialogs.confirm`. `keepOpen` is `backdrop: 'static'`, `className` is `windowClass`. A confirmation can have its middle part in bold |
| Date field and calendar | `date-picker.ts`, `calendar.ts` | `uib-datepicker-popup` |
| Days | `days.ts` | `new Date()`, `timezone: 'utc'` |
| Searchable list | `search-select.ts` | `ui-select`, of texts or of anything. `clearable` is `allow-clear`, `limit` is `limitTo` |
| Searchable list, several choices | `multi-select.ts` | `ui-select multiple`: `[(chosen)]` is the list of those picked |
| Pick a member, pick a race | `member-select.ts`, `race-select.ts` | The same `ui-select`, copied in each view |
| Members to pick from, name, age | `members.ts` | `MembersService`, `ageFilter` |
| Pages of a long list | `paging.ts` | `dir-paginate`, `dir-pagination-controls` |
| Previous / Next, for a list the server pages | `pager.ts` | The buttons of the two logs |
| Search box with its "x" | `search-box.ts` | `ng-model-options="{debounce: 150}"` |
| Tooltip | `tooltip.ts` | `uib-tooltip` |
| Marked search matches | `highlight.ts` | `highlight` |
| Times, paces, places in words | `format.ts` | `secondsToTimeString`, `resultToPace`, `rankTooltipOneLine` |
| Copy to the clipboard | `clipboard.ts` | Copied in each page |
| Member's photo or initials | `member-avatar.ts` | `member-avatar` |
| Flags | `flags.ts` | `UtilsService.getStateFlag`, `getCountryFlag` (removed) |
| Clicks counted for Analytics | `track.ts` | `track-event`, `Analytics.eventSoon` |
| Time typed as on a stopwatch | `stopwatch.ts`, `clock-text.ts` | `stopwatch-time` |
| What this browser remembers | `kept.ts` | `localStorageService` (same names, so nothing was lost) |
| Tab row that scrolls on a phone | `tab-row.ts` | `navTabs`, without the Stats pages' swipe |
| A result, a race: icons, texts and sports | `result.ts`, `result-icons.ts` | `result-icon`, `race-icon`, `raceinfoSportIcons` |
| Names of a result's runners, with their age | `result-names.ts` | `result-members-names` |
| A result's pace, by sport | `result-pace.ts` | `resultPace`, with `resultToPace` and the swim and bike ones |
| 1st, 2nd, 3rd | `ordinal.ts` | `inline_ordinal_suffix_of` |
| "Show more" under a long text | `show-more.ts` | `showMore` (removed) |
| Calendar of the days raced | `race-calendar.ts`, `race-calendar-panel.ts` | `StatsService.buildRaceCalendar` (removed), and its table in each view |
| Pie of the distances raced | `distance-pie.ts` | `d3-pie-chart` (removed). Plain SVG, without d3 |
| Chart.js 4 chart: the first one on the site loads Chart.js, with the parts named in `chart-js.ts` | `chart.ts` | `chartDirectives.js` (removed) |
| Links to a list of results | `results-lists.ts` | `$state.go('/results', { search })` |
| Text editor (TinyMCE) | `rich-text.ts`, `editor-html.ts` | `app-tinymce` (removed) |
| Libraries loaded when needed | `lazy-load.ts` | `LazyLoadService.js` (removed) |
| The legs of a multisport result | `legs-dialog.ts` | `resultDetailsModal` (removed) |
| A row lit under the pointer | `hover-lit.ts` | `ng-class="{hoverlistbg: hover}"` |
| A photo to upload: its checks and size | `photo.ts` | Copied in each form |
| Whole numbers only, up to a most | `digits.ts` | `only-digits`, `only-digits-for-min-sec`... (removed) |
| Pick a race type, a country, a state | `race-type-select.ts`, `place-select.ts` | The same `ui-select`, copied in each view |
| Reading a results page: columns, names, times | `extraction.ts` | `ResultExtractionService` (removed) |
| Form fields | `fields.ts` | `required`, `ng-minlength`... |

**Dates.** The database keeps a race day as midnight UTC, which is the evening
before in Maryland. In Angular a day is a text, `2027-06-15`, never a `Date`:
`dayOf()` reads it from the server's date, `midnight()` makes it one again, and
nothing in between depends on a time zone. Do not write `new Date(day)`. Tested
late in the evening in Maryland, in New Zealand and in Hawaii.

**The lists kept in the browser** (members, volunteer jobs...) are reached with
`site.cached('members')`, which gives a copy. `site.cached('races')`, every race
with its results, is too large to copy: never change anything in it.

## Adding or changing a page

1. **Picture it first.** For a change, run `npm run test:browser:update` before
   touching anything; add the page's dialogs, open lists and errors to
   `pages.spec.js` if they are missing.
2. **Write it** in `ng/pages/<page>/`, and add it to `ng/pages.ts`.
3. **Give it an address** in `ng/site/addresses.ts`, with its name and who may open
   it, and a title in `ng/site/titles.ts`.
4. **Compare:** `npm run build && npm run test:browser`. For a new address, run the
   address test with `UPDATE_ADDRESSES=1` (`tests/browser/README.md`).
5. **Keep calculations out of the component**, in a file without Angular, tested
   with Jest (`tests/support/ng.js`).

### What stands for what

For reading the old code in git (the last with AngularJS is `106582b`).

| AngularJS | Angular here |
|---|---|
| `ng-if`, `ng-repeat`, `ng-switch` | `@if`, `@for`, `@switch` |
| `ng-show` / `ng-hide` | `@if`; `[hidden]` only on an element without a `display` style (see Traps) |
| `$scope.x` | `signal()`, or `computed()` for what follows from others |
| `Restangular`, `$http` | `Api` (`ng/site/api.ts`) |
| `AuthService.isLoggedIn()` | `inject(USER)`, a signal |
| `NotificationService` | `inject(SITE).notify()` |
| `$uibModal`, `dialogs.confirm` | `Dialogs` (`ng/shared/dialogs.ts`) |
| `ui-select` | `<app-search-select>`, `<app-member-select>`, `<app-race-select>`. `append-to-body` is `appendToBody` |
| `uib-datepicker-popup` | `<p appDatePicker>`, with a `Day` as its value |
| `uib-tooltip` | `appTooltip`. `side="right"` is `tooltip-placement`, `tap` is `tapTooltipTrigger`. Lines instead of a text for `uib-tooltip-html`, or `{ html }` when it has formatting (what is unsafe is dropped) |
| `PageTitleService.set()` | `inject(SITE).setTitle()` |
| `dir-paginate` | `Paging` and `<app-pages>` |
| `date:'yyyy-MM-dd':'UTC'` | The same: Angular's `DatePipe` takes the same formats |
| `$state.go('.', { tab })` | `inject(SITE).setParams({ tab })` |
| A `$watch` on `authResolved` and the role | `onlyFor(['admin'])` in the constructor |
| `...WithCacheSupport()` | `inject(SITE).cached('members')` |
| `ng-model` in a form | Reactive forms, with the fields of `ng/shared/fields.ts` |
| `ui-sref="/login"` | `<a siteLink href="/login">` |
| `$stateParams`, `$location.search()` | `inject(SITE).param('token')` |
| `Analytics.event` | `inject(SITE).track()` |
| `auto-focus` | `autoFocus` |

| A native date field | `<input type="date" [value]="from()" (input)="...">`: its value is already a `Day` |
| `<input type="file" photo-file-input>` | `<input #file type="file" (change)="choose(file)">`; empty the field after |
| `ng-bind-html` | `[innerHTML]`, which drops anything unsafe too. Never `bypassSecurityTrust...` |
| `$rootScope.unseenActivityCount` | `inject(SITE).watchUnseen()` and `setUnseen()` |
| `$transitions.onStart()` to ask about unsaved changes | `inject(SITE).beforeLeaving()`; stop it in `ngOnDestroy` |
| `$broadcast('banner:preview')` | `inject(SITE).showBanner()` |
| `$uibModal`'s `keyboard: false` | `noEscape: true` in the dialog's options |
| `$http` with a file, or for a picture | `Api.upload()`, `Api.picture()` |
| `$state.go(..., { location: 'replace' })` | `inject(SITE).setParams(params, true)` |

### Traps

- A field left alone must send what was there, not an empty text: many older races
  have no order or distance name, and some a time of day in their date. The server
  looks for a race with exactly the same details. `unlessSame()` in `forms/values.ts`.
- `[hidden]` does nothing on an element whose class sets `display` (buttons,
  `.help-block`). Use `@if`, or `[class.is-hidden]` for what must stay in the page.
- Angular drops the space after an `@if` or `@for` block, even with
  `preserveWhitespaces`, and what follows moves by 3 pixels. Put the space
  inside the block: `@if (x) {<b>..</b> }`.
- A list in a dialog is cut off at the dialog's edge unless it has `appendToBody`.
- `[value]="x()"` on a text field can take away the space someone just typed,
  when `x` is the trimmed text. See `search-box.ts`.
- A plain `<a href>` loads the whole site again. Use `siteLink`.
- Angular does not trim text fields. `textField()` and
  `emailField()` refuse only-spaces, and `trimmed()` gives what to send.
- In AngularJS an invalid field has no value, so messages comparing two fields
  wait until both are valid (`mismatch()`).
- `.gitignore` ignores every folder named `results`, except under `ng/`.
- `[srcdoc]` on an `<iframe>` goes through Angular's sanitizer, which would strip
  an email's styles. `email-frame.ts` sets it itself, with the sandbox first.
- `uib-tooltip` without `tooltip-append-to-body` put the tooltip beside the
  element, which nudged its neighbours. `appTooltip` does not, so pictures of
  an open tooltip can differ there.
- A browser adds the `<tbody>` missing from a table in a template; Angular does
  not, and the styles for `tbody` are lost. Write it.
- `site.cached('members')` has no achievements: `site.cached('membersWithAwards')`.
- A row of tabs (`nav-tabs`) needs `appTabRow` for its arrows on a phone.
- A list open in a window is moved to the end of the page: what is above a
  window needs a higher `z-index` than 1050 there.
- In a browser test, wait for what the last click changed before the next one:
  Angular redraws a moment later, not within the click.
- `[innerHTML]` drops `style` attributes. Report shows an email table that needs
  them, so it uses `bypassSecurityTrustHtml`: every name in the
  table is escaped, and the rest is typed by the admin who sees it.
- An application's emails are previewed the same way (`email-html.ts`), as the
  server cleans them. The dialogs use plain text fields: the text editor
  (TinyMCE) is only for the members' bios.
  It is version 8, used under the GPL (`license_key: 'gpl'`), with its "version 5"
  look. It always puts text in paragraphs; the bios are bare text and `<br>`, so
  `editor-html.ts` takes out the ones it adds (they carry `data-bare`).
- `date:'medium'` has one more comma than in AngularJS. Write the format out:
  `'MMM d, y h:mm:ss a'`.
- `track` in `@for` with nothing between the items: write `@for (...) {<li>..</li>}`
  on one line where a space would show.
- Chrome draws the text of some `<select>` a pixel higher or lower by chance.
  Those are masked in the pictures (`jumpy` in `pages.spec.js`).
- Moving calculations: keep them in a file without Angular, and run it against
  the old code from git on real data before deleting the old one.
- Some `ui-select` lists only highlight what is typed and do not filter
  (no `| filter` in the view). `keepAll` does the same.
- `null >= 0` and `null < x` are not what a sort expects: results without an age
  grade came first in one direction. Say where they go (last, in both).
- Putting an element back where it already is takes the focus from it. A
  directive that moves an element checks `isConnected` first.
- A `linkedSignal` starts over whenever a signal it reads changes, even when the
  part it needs is the same: reloading a member restarted the photo's spinner,
  and an unchanged `<img>` never says `load` again. Read that part through a
  `computed()`. The test members have no photo: a test about one must add it.
- A list that comes from the caches is empty at first: do not say "nothing
  matches" before it has loaded.
- A browser test that presses Back must wait for the page to have changed, not
  only the address. The router ignores a Back pressed in between: the address
  goes back and the page does not. It did so before Angular, and takes less than
  a few hundredths of a second when the page's files are already there.
- A pop-up put at the end of `<body>` takes its color from there, not from the
  page (`.jumbotron` is blue, `<body>` gray): the calendar copies its field's.
- On a phone, anything absolute that sticks out of the screen widens the page,
  and moves the tab bar at the bottom. `placeBelow` keeps pop-ups inside.
- Leaflet fails (`_leaflet_pos`) when its map is removed during a zoom. The map
  leaves the page at once, and is removed half a second later.
- After picking something in a test, wait for what goes or comes with it before
  clicking in the same list: the click may land on the old row.
- `new Date(race.racedate)` in a native date field showed the day before, and
  saved it. `dayOf()` and `midnight()` do not.
- What an `<ng-template>` is given (`let-x`) has no type: a wrong name shows
  nothing and the build does not complain. Prefer `@if (x(); as x)` in place.
- Chart.js's own functions need the chart they belong to:
  `chart.getDatasetMeta(0)`, never `const { getDatasetMeta } = chart`.
- Two date fields in one group (`.input-group`), as for a membership: see
  `.daterangecol` in `_members.scss`.
- `{` and `}` in the text of an attribute end the template's blocks: put such a
  text in the component.
- `POST /api/members` answers a refusal with status 200: look for `success`.
- Someone with the site open during a deploy may ask for an Angular file that is
  gone. The page then offers to reload.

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

## Pages moved

| Page | Date | Differences |
|---|---|---|
| Race Types | Dec 23, 2026 | See the pilot results |
| Contact, Gallery | Dec 23, 2026 | The "x" on a message closes it (it did nothing) |
| Log in, Sign up, Forgot and Reset password, Email and Magic login | Dec 23, 2026 | A login that fails for want of a connection says so (it said nothing). A link asking to return to another site no longer passes that address on |
| Profile | Dec 23, 2026 | None |
| Volunteer Jobs | Dec 23, 2026 | Cancelled edits are discarded; refused saves and removals say so. See "Dates" below |
| Volunteer Submissions | Dec 23, 2026 | None. It shares the add dialog of Volunteer Jobs, so both moved together |
| Users | Dec 23, 2026 | Refused saves and removals say why, and a user stays in the list when not deleted. "Add" and "Edit" wait for the members to be loaded |
| Activity Log | Dec 23, 2026 | The comments diff has no stray indent or empty line. A deletion that fails says so |
| Email Log | Dec 23, 2026 | None |
| Age-grading Tables | Dec 23, 2026 | None |
| Hosted Pages | Dec 23, 2026 | An old error message goes away on the next change. The icon buttons have names for screen readers |
| Corrections, Result Submissions | Dec 23, 2026 | None |
| Race Series (list, one series) | Dec 23, 2026 | On a phone, the names used are apart (they ran together) and the first tabs start 4 pixels further left. A race on January 1 counts for its own year, not the one before. A tick that could not be saved is taken back. After emptying a series into another, the page goes to that one, as before |
| Report | Dec 23, 2026 | Results that cannot be loaded say so. Same document, email table and text, word for word: checked on every half-year since 2013 |
| Requirements | Dec 23, 2026 | Data that cannot be loaded says so (it kept spinning). Same numbers for every year since 2013, on both standards. **Added Dec 24, 2026:** the tab "Ready for 2028?" (`readiness.ts`): how today's members would do on the standard everyone is on after the transition, with the results of the chosen year, and what each still misses. Its year and standard come from `config/teamRequirements.js`; the tab goes away by itself on January 1, 2028. The tab, year and total picked are in the address |
| Comp Race Forms (list, one form) | Dec 23, 2026 | Race dates are the right day in the form and the list of races (they were a day early, and saved so when changed). On a phone, the email buttons wrap instead of running off the screen. Opening, closing or copying that fails says so. "Copied!" shows on the last button used only |
| Applications | Dec 23, 2026 | The placeholders of the email templates are there and can be inserted (their box was empty, for an error in the view). Something refused says so in the site's own message, not in a dialog |
| Banners | Dec 23, 2026 | "Save all" says when a banner was not saved (it always said all were). What is edited while a save is under way is kept. Renaming keeps an unsaved title position. The arrow of "Current members without a banner" turns when opened. Leaving with the Back button deletes the photo being framed from the server |
| Age and Year records | Dec 23, 2026 | The tooltip on Year records says "Year 2024", not "Age 2024". Same records on the real data, for every choice |
| Awards | Dec 23, 2026 | None |
| About age grading | Dec 23, 2026 | None |
| Age grade calculator | Dec 23, 2026 | None. Same numbers as before, tried at every distance |
| Pace adjustment | Dec 23, 2026 | None |
| Series (list, one series) | Dec 23, 2026 | None |
| Not a Cult | Dec 23, 2026 | With no parkrun at all, it says so (it stayed empty) |
| Team Members | Dec 23, 2026 | A member just added is in the list at once (it took a reload). A refused save says so |
| Member's bio and results | Dec 23, 2026 | See "Member pages" below |
| Member's records | Dec 23, 2026 | The edit and remove icons work (they did nothing) |
| Member's volunteer jobs | Dec 23, 2026 | **Public**, as asked: visitors had to log in. The year menu and the search work (they did nothing), and so does the remove icon |
| Member's statistics | Dec 23, 2026 | See "Statistics and head to head" below |
| Head to head (all teammates, two members) | Dec 23, 2026 | See below. The old address `/members/head-to-head/...`, whose page was gone, leads to the list |
| Year in review (a member's, the team's) | Dec 23, 2026 | None. Under the Stats tabs for the team's |
| Forms: a member, their bio, their photo | Dec 23, 2026 | See "Member forms" below |
| Stats: Racing Stats, Volunteering, US and World maps, Progress Map, Participation, Team Members | Dec 23, 2026 | See "Stats" below |

Statistics and head to head:

- Every figure was compared with the old code on the real data, for all 191
  members: the same.
- Dates of races are the right day in the chart and in head to head (they were a
  day early in Maryland).
- Head to head shows all five tabs (it lacked Records and Volunteer Jobs), and
  "0 races" for two who never met (the number was missing).
- Personal bests open on the first surface that has any (always on road before).
- Data that cannot be loaded says so.

Member forms:

- **"Remove photo" works.** Its question never showed, so no photo could be
  removed.
- On a wide photo, the thumbnail's square no longer starts partly outside it.
- Each membership needs a start date. An empty end date is an ongoing one.
- An empty date of birth has to be filled in.
- A new member that the server refuses says so.
- The bio form only knows its ten questions, and **drops any other from a bio
  when it is saved, as before**: "PRs", "Running goals for 2016" and the like, in
  56 of the 148 bios. Kept as it was (decided December 23, 2026).

Member pages:

- Swimming results show their pace per 100 m and cycling results their speed in
  mph; both were in minutes per mile.
- Sorted by age grade, results without one are always last. Everything else sorts
  and filters as before: compared on the real data, 191 members and 8,679 results.
- "View details" shows the race's name, date and type. They were blank, with
  errors in the console.
- The bio shows before the results have loaded.
- After removing a member, the page goes to the list. So does the address of a
  member who does not exist (it stayed empty).
- Saves, removals and loads that fail say so.
- The tooltip of a comment opens with a tap on a phone, and the one on places is
  no longer cut off at the edge of the card.
- The search field in the list of race types is about 10 pixels wider.

Users, Activity Log, Age-grading Tables, Hosted Pages and Race Series now send anyone who is
not an admin to the home page, as the others did. Before, they showed an empty
page (the server gave them nothing).

Dates, on both volunteer pages:

- A new job starts on today's date by the visitor's own clock. Before, in the
  evening (from 8 pm in summer, 7 pm in winter) it started on tomorrow's.
- "Jan 1st" is January 1 in an empty field too. Before, it gave today or so.
- Reopened, the calendar starts at the days, not at the months or years it was
  left on.

Every state of these pages (errors, messages, expired links, the code step,
editing) is pictured: `STATES` in `pages.spec.js`.

### Stats

The figures were compared with the old code's on the real data (2,597 races, 191
members), for All Time and every year since 2013: all the same. So were the maps
of the 185 members who have raced, and the three routes of the progress map in every year.

- Racing Stats: picking a year is immediate. The page is 16 pixels shorter, all
  of it blank under the footer, and 8 pixels in a year without races.
- Progress Map: changing route or leaving while the map zooms no longer fails in
  the console.
- Participation: the order picked stays when the dates change (it went back to
  the most races first). Dates that are not dates ask for nothing.
- On a phone, the calendar of every date field fits the screen (Saturday was cut
  off).
- Anything that cannot be loaded says so.
- Every other page is lighter: d3 (53 KB compressed) loads with the maps only,
  and `app.min.js` is 22 KB smaller compressed.
- US and World maps, Dec 25: drawn by the site itself (`race-map.ts`, `map-shapes.ts`) with
  current d3 modules, no longer by Datamaps and d3 3. Same outlines (`public/data/maps`), colours,
  zoom and drag. The label of a state and a click on it work again: Datamaps moved a shape within
  the page when pointed at, and Chrome then lost the click. A new window width draws the map
  again; on a phone, the browser's bars coming and going no longer undo the zoom.

Swiping between them (`navTabs`) was fixed after the move; most of it was so before:

- Each swipe left a 4 second timer, which could end the next one: that page then
  stayed off the screen, blank, and could not be swiped. It is cancelled now.
- A swipe can start on a chart, only not on a map. It no longer has to wait for the
  last page to settle.
- The cover stays until there is a page under it (an Angular page is empty while
  its files load).
- A second finger, or a page drawn again under the finger, no longer leaves a swipe
  half done.

### A race, a result and the records

| Page | Date | Differences |
|---|---|---|
| A race | Dec 23, 2026 | The sort picked stays after a save. The star that sorts by age grade is there when any result has one (it looked at the first only). A removal that fails says so |
| A result | Dec 23, 2026 | None |
| Records | Dec 23, 2026 | The list is asked again after an edit or a removal. If it cannot be loaded, the page says so |

The calculations were compared with the old code's on the real data: the figures,
highlights, achievements, sorts and dots of all 2,597 races; places, ties and gaps
of the records at every distance; and for 620 results (one in 14) the placements,
standings and their links, chart, bars, years and equivalent times. All the same.

- What a page works out is in files without Angular (`race.ts`, `standing.ts`,
  `record-list.ts`), tested in `tests/ngResults.test.js`.
- Letters that follow an icon or an emoji can be drawn a fraction of a pixel away
  from where they were. Nothing else moved.
- Pressing Back within milliseconds of opening a page, before it has started, can
  make it ask for something named "null" (a 404, on a page that is already gone).
  The tests wait for the page first.
- A test that adds a result to a race waiting to join a series confirms it there:
  use an edition already in its series.
- Deleted with them: `achievement-feed`, `result-pace-raceinfo`, `ranking-result`,
  the `secondsToTimeDiff` filter and `getRaceVolunteerJobs`. The `result-icon`,
  `race-photos` and `result-pace` directives stay for the race list on Home.

### The results by race and by result

| Page | Date | Differences |
|---|---|---|
| Both, their filters | Dec 23, 2026 | Picking a race type, place or member empties its list again (it kept showing the last one, even once removed). A range being typed is left alone until one leaves the field. A place without races stays as a filter, with no results, instead of being dropped. The members' tooltip says what the list does with them. Fetched only when opened: the sliders (noUiSlider). Dec 25: the handle and the list follow the mouse again (the slider was told its own position at each step, which starts an animation it doesn't move during), and the address is written at most every 0.4 seconds while it moves (`address-keeper.ts`): Safari refuses more than 100 changes in 30 seconds |
| By race | Dec 23, 2026 | The order picked stays when the filters change. The question before removing a race says "race", not "result". After an admin's change, that race at once and then the whole list are asked again |
| By result | Dec 23, 2026 | "Age grade up to 70%" leaves out results without an age grade, as by race. The menu of a row closes when it asks to confirm |

Compared with the old code's on the real data (2,597 races, 8,679 results): the
choices of the filters, 110 sets of filters by race and 145 by result, with their
addresses, counts and tags, every order, and every cell of the rows. The same, but
for the two differences above and for results at exactly the same pace, now newest
first (rounding decided before).

- `filters.ts` (the panel's), `race-list.ts` and `result-list.ts` hold what the
  pages work out, without Angular: `tests/resultLists.test.js`.
- `every-race.ts` has the races, and asks for them again. `filter-counts.ts` counts
  the filters for Analytics, under the same names as before.
- `cell-tips.ts`: one tooltip for the whole list by result, not one per cell.
- The browser scrolls to a field with the autofocus one frame after it is drawn: a
  page that scrolls elsewhere on arrival must wait for the next frame.
- A static attribute on a component stays in the page: `placeholder="x"` for an
  input of that name also made the wrapper match. Write `[placeholder]="'x'"`.
- The invented team's missing values are now left out rather than null, as in the
  real database (`tests/browser/server.js`).

### The result and race forms

In `ng/pages/results/forms/`, downloaded when first opened.

| Form | Date | Differences |
|---|---|---|
| Result | Dec 23, 2026 | "Is MultiSport?" gives the first leg at once (broken since AngularJS 1.8). A race already on the site is recognized after switching from an odd distance to a usual one. Enter in a field no longer presses the first button of the form. After "Clear form" an edit can be saved. No red borders after "Clear form". The warnings go after "Save and add another" |
| Race | Dec 23, 2026 | A part of a time that is emptied stays empty instead of turning into 0. Enter in the link field reads the results |

- `values.ts` (what each form starts from and sends) and `proposals.ts` (what a
  results page would change) are without Angular: `tests/ngResultForms.test.js`.
- Compared with the old code on the real data: every race (2,597) and result (8,679)
  saved unchanged sends the same, and reading results pages gives the same on
  17,000 cases.
- `race-fields.ts` and `series-picker.ts` are shared by both forms.

### Submitting, the correction form, the extractor

| Page or form | Date | Differences |
|---|---|---|
| Submit result | Dec 23, 2026 | A place of 0 or 1.5 is refused ("Whole numbers only."); it was left out without a word |
| Submit volunteer | Dec 23, 2026 | None |
| "Suggest a correction" | Dec 23, 2026 | None |
| Result extractor | Dec 23, 2026 | An odd distance picked from the suggestions is saved with its length. The warning that the page has another date shows the right day (it was one early). A part of a time that is emptied stays empty. "Saving..." no longer shows while a table loads. Those who are not admins go to the home page |
| `/mcrrcreport?from=&to=`, results to paste in an email | Dec 23, 2026 | Works again: the server never answered its request, whose `sort` ended with a space |

Compared with the old code on the real data: the list of distances, the races and the
names proposed as one types (1,660 cases), and the team found in 5,998 rows of results.

- `submit.ts`, `suggestion.ts` and `extractor.ts` hold the rules, without Angular:
  `tests/ngSubmitPages.test.js`. The pages send for real in `behaviour.spec.js`.
- `OpenList` (`open-list.ts`) is the keyboard and mouse of a list under a field, for
  the names, races and distances.
- The distances raced equally often now always come in the same order (server).
- A visitor gets the form for corrections and the submit pages without the extractor.

### Home

| Page or part | Date | Differences |
|---|---|---|
| Home | Dec 24, 2026 | A result whose only achievement is a birthday no longer gives an empty row (nor counts for the pages of the list). "No race results yet" and the "in review" card no longer show for a moment while loading. Achievements and the latest races follow an admin's edit at once |
| Runner on the podium, with its style picker | Dec 24, 2026 | The look kept with the account also arrives when the page is opened directly |
| Weather map of the pace tool | Dec 24, 2026 | None |

Compared with the old code on the real data: achievements, ins and outs and the year in
review for 991 dates since 2013, the latest result of 191 members, and "On this day" for
each day of the year. The same, but for the order of members who joined or left on the
same day with the same start date, which was the database's.

- **Every form:** a form just opened no longer takes the cursor from a field one is
  already in (`focusFirst()` in `auto-focus.ts`). The result form moved it up to 0.4
  seconds after opening: the seconds typed by a test landed in the race's name, which made
  another race. That was the failure of December 23 nobody could explain.
- `home.ts`, `moments.ts` and `../tools/runner.ts` hold the rules, without Angular:
  `tests/ngHome.test.js`. A day's moment is drawn by chance: `dayOf()` takes the chance,
  and the picture tests set `Math.random`.
- The race list is the one of the results (`app-race-rows`), given the latest races:
  `new EveryRace(site, 'latestRaces')`. The podium and the map are no longer bridged.
- An SVG drawn by a component: its outermost elements are written `<svg:g>`, or the
  browser takes them for HTML and shows nothing.
- Home needs the list of members with their photos (`site.cached('membersWithPhotos')`),
  shared with Team Members: one request fewer.
- Pictures: the runner's look and the colours of the record holders are random. Removing a
  library that drew a random number at startup changed them all once. A test of a random
  thing sets it with `chance(page, 0)`.

### The frame

| Part | Date | Differences |
|---|---|---|
| Menus, banner, birthdays, footer, Stats tabs, addresses, login | Dec 24, 2026 | "Logout" is a real link. If the site cannot load, it says so instead of staying blank. The Submit button no longer stays dark after its menu closes |

- Every address was opened before and after as a visitor, a member, a captain and an
  admin: where it ends, its title, its place in the menus and the page views sent to
  Analytics, with every link of the menus. The same (`tests/browser/addresses.json`).
- The series, and one race's or result's figures, worked out in the browser were
  compared with the old code on the real data: 348 series, 2,598 races and 145
  results (one in 60). The same.
- What a visitor downloads to start: 102 KB compressed, instead of 287 and 48.
- The libraries' own styles hid in their JavaScript: `.ng-hide`, the calendar's.
  They are in `ng/styles/` now.
- `GET /api/results` with a `sort` the database refuses answers with an error. It
  never answered.
- Removed from the server: `/updatePbs`, which nothing used and could only fail.
  `/updatePBsandAchivements` does its work.
- `npm run lint` now reads the server, the scripts and the tests. The four mistakes it
  found are fixed.

### The forms with a page of their own

| Page | Date | Differences |
|---|---|---|
| A race's sign-up form (`/form/...`), with its log in | Dec 25, 2026 | Changing a response shows the result chosen before (the list looked as if nothing was), and works when no projected time was given (the empty field held a dash that could not be sent). "1:75" is refused as a time. If the form cannot load, the page says so |
| The application to the team (`/apply`) | Dec 25, 2026 | The oldest race date offered is the oldest one the server takes: it was a day too early. In the evening, tomorrow is no longer offered as a race date |

- Compared in pictures with the version before, on a computer and a phone: logged out,
  refused, the login link, an account, each kind of result, a banner, a closed form; the
  application with every error and note, under the 70% and the 72% standard, and sent.
  The same.
- Before: the pages wrote their own requests, log in and times in Alpine.js, loaded with
  Bootstrap and the icons from other sites.

## What is left

Nothing of AngularJS. For later, each on its own:

- Titles for a few admin pages that only have the site's (Email Log, for one).
