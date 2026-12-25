# Site style guide

The look introduced on the member pages (October 2026) and rolled out to the
stats, results, records, tools, race, series and result pages, and the
admin pages (users, volunteer jobs, applications, hosted pages, banners,
result extractor, activity log, email log). Use it for any
page you restyle or add so the site stays consistent.

The styles are Sass. What only one component draws is in a file beside it
(`users-page.ts`, `users-page.html`, `users-page.scss`); the rest is in `ng/styles/`:

| File | What is in it |
|---|---|
| `bootstrap.scss` | Bootstrap 5: its settings, and the parts of it the site uses |
| `theme.scss` | The site's look on Bootstrap where it has no setting for it; the site's own tables |
| `_tokens.scss` | Colours, sizes, `$phone` and `$above-phone` |
| `_mixins.scss` | Looks several pages share (buttons, cards, tabs, labels...) |
| `site.scss` | The list of the files below, in the order they are read |
| `_page.scss`, `_helpers.scss` | The page and the box around its content; one-class helpers (`.nowrap`, `.bold`, `.is-hidden`...) |
| `_buttons`, `_tags`, `_avatar`, `_cards`, `_tables`, `_tabs`, `_forms`, `_select`, `_tooltips` | One look each, wherever it is used. `_tables` has the phone cards (`pc-table`), `_forms` the filter rows, `_select` the searchable lists |
| `_result-colors`, `_results-lists`, `_results-filters` | Colours of a surface or an age grade; every list of results; the search bar and filters above them |
| `_frame`, `_dialogs` | Birthdays and notices; the window of every dialog, and what several forms share in it |
| `_members`, `_account`, `_race-pages`, `_records`, `_stats`, `_tools`, `_submit`, `_admin` | What several components of these pages draw, or what no component's file can reach |
| `vendor/` | The loading bar, the notices and the small question window, as plain CSS: do not add to it |

**Where does a rule go?** Drawn by one component: its own file. A look used in several places
(a button, a tag, a table): the file of that look. One area's pages: the area's file. The looks
are read before the areas, so an area can change a look with a selector as heavy as the look's
own. A rule and its phone version stay in the same file.

`ng build` makes one `public/dist/ng/styles.css` of them, in the order of `styles` in
`angular.json`; `npm run dev` rebuilds it on a change (reload the page). Nothing built is
in git. The two public forms are apart. A race's sign-up form (`/form/...`): `ng/forms/`, which
makes `public/dist/forms/styles.css`, with Bootstrap as it comes instead of the site's settings.
The application (`/apply`): the same Bootstrap from a CDN (change its version in
`views/applyForm.ejs` with the one in `package.json`), with plain CSS in `public/css/`.

### Bootstrap

The site is on **Bootstrap 5.3**, set to look as it always has (square corners, its blues, 15px
text). What to know before using something of it:

- **Only the parts listed at the end of `bootstrap.scss` are there.** Accordions, offcanvas,
  popovers, spinners, `.form-check`, `.form-select`, the borders and flex utilities... are not:
  add the part's `@import` line (or the family in the list of utilities) to use one.
- **No Bootstrap script.** Menus, dialogs, tooltips and the calendar are the site's own
  (`ng/frame/dropdown.ts`, `ng/shared/dialogs.ts`, `tooltip.ts`, `calendar.ts`): `data-bs-*` does nothing.
  Tooltips are styled in `theme.scss`.
- **Tables are the site's own**, in `theme.scss`, under Bootstrap's names (`.table`, `-sm`,
  `-bordered`, `-striped`, `-hover`, `-responsive`): Bootstrap's colour every cell and
  would cover the site's row colours.
- **Columns:** `col-md-*` from 768px, `col-lg-*` from 992px, `col-xl-*` from 1200px. Under 768px
  they go one under the other, as plain blocks. Columns only work directly in a `.row`. They are as
  tall as what is in them; for equal ones, `align-items: stretch` on the row. For a line as wide as a
  row without columns in it: `.wide-line`.
- **Utilities are not `!important`** (`.text-end`, `.d-none`, `.mb-3`...): a rule of the site can win over them.
- **`btn-secondary` is the plain grey button.** `.active` goes on the link of a tab or a menu
  (`.nav-link`, `.dropdown-item`), and on the `li.page-item` of page numbers.
- **Kept from before, in `theme.scss`:** `.jumbotron`, `.form-group`, `.has-error`, `.checkbox`,
  `.radio`, `.checkbox-inline`, `.form-inline`, `.btn-xs`, `.caret`.
- Write sizes in px: Bootstrap 5 made `1rem` 16px (it was 10px).
- Icons are FontAwesome 4.7 (`fa fa-...`). A name from 5 or later, such as `fa-equals`, shows nothing.

Another look for all buttons, fields or cards: first see if `bootstrap.scss` has a setting
for it (`node_modules/bootstrap/scss/_variables.scss` lists them all), then `theme.scss`.

### Styles beside a component

Its file is named in `styleUrl`, comes with the page's own code, and starts with
`@use 'tokens' as *;` or `@use 'mixins' as *;` if it needs them. Angular marks its selectors
with the component's own attribute, so:

- **They only reach what that component's own template writes.** Not a component inside it, not
  `[innerHTML]` (an email, a comment's differences), not what code makes with `createElement`
  (head to head's chart reads its colours that way; the birthday line measures copies of its
  names), a tooltip's lines, or a map's button. Those styles go in the area's file in `ng/styles/`.
- **A component inside it: only its own tag** (the avatar's `span`, with the classes it is given), and
  nothing further in. A page that styles the inside of a shared component (the searchable
  lists, a card's header) does it in `ng/styles/`.
- **A class picked in code can have a second user**: search the `.ts` files too before moving
  a rule (the race list and the series list both write `ir-sort-idle`).
- **The component's own tag** is `:host`, and a class on it `:host(.my-class)`: see
  `ng/shared/race-calendar-panel.scss`.
- **A file with two components** has one style file for each: `member-header.scss` and
  `member-header-member-tabs.scss`.
- **Every part of a selector must be in that template.** `.modal .my-class` never matches in a
  dialog's file (`dialogs.ts` draws `.modal`), nor `.my-page .part` in a part's file.
- **They win over `ng/styles/`.** They come after it, and the mark counts as one more class
  for each part of the selector. To override one on a phone, or for a variation of
  the same element (`.my-tag.is-small`), write that rule in the same file.
- **`@keyframes` get the mark too**: one that several components use goes in `ng/styles/`.
- They stay in the page after it is left (`ng/main.ts`): the Stats swipe shows copies of pages.

In a rule, write the declarations **before** the nested blocks: Sass keeps the order, so a
declaration after a nested `@media` would win over it.

## Colors

| Use | Value |
|---|---|
| Titles, active text, dark accents | `$brand-primary-dark` (#006687) |
| Accents, underlines, icons, selected buttons | `$brand-primary` (#008cba) |
| Light tint: table headers, tiles, hover rows | `$brand-primary-very-light` (#F7FBFC) |
| Body text | `$gray-dark` (#333) |
| Muted text (subtitles, dates, inactive tabs) | `$slate-dark` (#5b707a) / `$slate` (#62767f) |
| Labels before a value on phones, icons at rest | `$slate-light` (#657a84) |
| Quiet grey text (notes, "No results") | `$gray-light` (#737373). **No text lighter than this or `$slate-light` on white**: below a contrast of 4.5 to 1 it is hard to read |
| Lines, dots and fills, never text | `$gray-soft` (#999) |
| Card / table frame | `$line` (#d5e1e6) |
| Row dividers | `$line-light` (#edf1f3) |
| Button and chip frame | `$line-dark` (#c8dbe4) |
| Your own row, something to look at | `$highlight-bg` (#fff8e1), `$highlight-edge` (#f0ad4e) |
| Tinted boxes and tags | `$success-bg` / `-edge` / `-text`, `$warning-edge` / `-text`, `$danger-bg` |
| Page background | `$page-bg` (#d3dfe4), the grey-blue jumbotron — leave it |

Use the name, not the number: `_tokens.scss` has them all. A colour only one component uses is
named at the top of its own file (`race-calendar-panel.scss`).

Keep existing data colors as they are (member 1 / member 2 colors on
head-to-head, podium gold/silver/bronze rows, the pace-adjustment heat grid,
win/loss row tints).

## Cards

Every section of a page is a **white card** on the grey background.

```scss
background: #fff;
border-radius: 12px;
box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);
padding: 20px 24px 22px;   // 16–24px depending on density
margin-bottom: 20px;
```

- Reusable class: `.member-card` (with `.member-card-header` for its title row).
- Restyling Bootstrap `.card`s instead: drop the border and gradient heading,
  apply the card values above.
- **No coloured stripes** — no top border bar, no left accent bar (users
  rejected both).
- Cards that contain dropdowns must use `overflow: visible` so an open list
  hangs over the card instead of being clipped.

## Card titles

Dark-blue title over a 2px blue underline, spanning the card's content width.

```scss
color: $brand-primary-dark;
font-weight: 600;          // 700 for page-level titles
font-size: 18–20px;        // 24px for a page title card
padding-bottom: 10px;
border-bottom: 2px solid $brand-primary;
```

- Icon before the title: `color: $brand-primary`.
- Controls (buttons, pickers, counts) sit on the right of the same row
  (`display: flex; justify-content: space-between`).
- A small count goes in a light pill: `.member-results-count`
  (e.g. "76 races", "6 awards").
- Page-level title cards (Participation / Team Members Stats, the tools):
  title `display: inline-block` so the underline fits the text, grey subtitle
  under it.

## Labels

Field labels and stat-tile captions: small, blue, all caps.

```scss
font-size: 11px;
font-weight: 700;
letter-spacing: 0.08em;
text-transform: uppercase;
color: $brand-primary;
```

## Tabs / page switchers → menu items

Page-level navigation (member tabs, stats tabs, Race / Individual / Series
switch, By Age / By Year, Calculate / All standards) is a **menu**, not buttons:

- plain text (with icon), `font-weight: 600`, `color: $slate-dark`;
- thin line under the whole row: `border-bottom: 1px solid rgba($brand-primary, 0.25)`;
- current item: `color: $brand-primary-dark` + `border-bottom: 3px solid $brand-primary`;
- hover: dark text + `rgba($brand-primary, 0.35)` underline;
- no backgrounds, no pills, no rounded corners.

In Sass use the shared mixins: `@include site-menu-tabs-row` on the row,
`@include site-menu-tab` on each item, `@include site-menu-tab-on` for the current one
(Applications, Race Series and Correction Requests use them).

## Buttons → square "Team Best Times" buttons

All buttons and toggle groups use the existing `.mcrrc-btn` look
(`@include mcrrc-btn-look` mixin):

- white, 1px `$line-dark` border, **4px radius** (not pills), light shadow,
  blue bold text;
- selected / on: `.is-on` (or `.active`) → filled `$brand-primary`, white text;
- toggle groups: separate buttons with a 4px gap, not a fused segmented bar;
- main action of a page (e.g. Submit Volunteer Job): `.member-primary-btn`
  (same shape, filled blue).

In markup prefer `class="mcrrc-btn" [class.is-on]="…"`. When a page
already uses Bootstrap `.btn` classes, apply the mixin in a scoped rule
instead of rewriting the markup. Button text is normal case
("All members"), never all caps.

## Dropdown pickers (the searchable lists)

`_select.scss` has all of their look; `site.scss` reads it first, so any page can change it.
Keep the blue gradient; make it rounded and lifted: add `class="stats-year-select"`
to the `<app-search-select>`.

- rounded 8px, soft blue shadow, bold left-aligned text;
- white chevron (the grey arrow box is made transparent);
- open list: rounded rows with a soft white highlight
  (`rgba(255,255,255,0.2)`) instead of a flat bright band;
- size with an extra class (`min-width`), not an inline `style`.

Plain `<select>` / inputs: `border-radius: 8px`.

## Tables and lists

Tables sit **inside** a card, framed:

```scss
border: 1px solid $line;
border-radius: 8px;
border-collapse: separate; border-spacing: 0;
box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
```

- header row: `$brand-primary-very-light` band, labels in the small blue/dark
  all-caps style, `border-bottom: 2px solid $brand-primary`;
- rows: `border-top: 1px solid $line-light`, hover tint `$brand-primary-very-light`,
  text `#333`; no zebra stripes;
- reusable class: `.member-table`.
- Existing results lists (`.results-list` on the bio page, race results,
  records): **don't restyle the rows** — only frame the list and put it in a
  card. The owner asked for the result table itself to stay as it was.

## Status tags, icon buttons, filter rows

- **Status / role tags** (Published, Draft, admin, approved…): `.site-tag` plus
  `.site-tag-success` / `-warning` / `-danger` / `-info` / `-muted`. Flat,
  4px corners, no shadow, so they never read as buttons. A clickable one is a
  `<button class="site-tag site-tag-toggle">` (e.g. a user's enabled/disabled).
- **Row actions** (edit, delete, copy link): `class="mcrrc-btn site-icon-btn"`,
  add `is-danger` for delete (red icon, red fill on hover).
- **Filter row** above a table (labelled selects, search with a clear ×, count
  pill): `<div class="site-filters">` with `<label class="site-search">` for the
  search; set select widths in the page's own block. Add `site-filters-stack`
  for the phone layout below (every filter row should). The count goes in the
  card's title row, not the filter row; a Clear button (shown only while a
  filter is set) is `class="mcrrc-btn site-filters-clear"` at the end of the
  row, and never goes on a line of its own. On desktop, wrap the last
  filters and Clear (the search, a checkbox, Clear) in
  `<div class="site-filters-tail">`: the row then breaks before the group or
  not at all, at any page width. On a phone the group dissolves into the
  grid and Clear takes the half-row beside the last filter (a checkbox, or a
  search marked `.site-filters-half`). Dates are a From / To pair of `type="date"` inputs,
  both days included.
- **Pages built on `.crf-chip`** (comp forms, applications, banners): apply the
  `.crf-chip-square()` mixin in the page block instead of restyling each chip.

## Stat tiles

Numbers like "76 total races": light-blue tile (`$brand-primary-very-light`,
1px `rgba($brand-primary, 0.15)` border, 10px radius) or a white card,
number in `$brand-primary-dark` bold, caption in the small blue label style.

## Member page specifics

- Header: name (34px, 700, dark blue); attributes underneath as quiet text in
  a faint box — category and gender together ("Master Female"), age only for
  admin/captain ("· Age 47"); membership dates on their own grey line.
  No pills, no accent bar for the attributes.
- Admin edit/delete icons pinned top-left of the header; awards card
  top-right (icon tile + "ROY 2017" caption).
- Bio: photo left, "About {name}" card right; labels from the stored HTML
  (`<span class="bold">`) shown as small blue headings; long bios collapse with
  the `show-more` directive.
- Photo: 12px radius, 4px white frame, soft shadow.

## Responsive notes

Desktop (768px and up) is the reference design and must not change. Phones
(under 768px) get their own rules, after the desktop's in the same file,
under `@media #{$phone}` (767px and less).

- Phone rules: `@media #{$phone}`. What only a computer gets: `@media #{$above-phone}`. Do not
  type 767px or 768px.
- On desktop `.container` keeps `min-width: 992px`. On phones the global
  rules lift it, and `col-sm-*` columns stack one per row (a column that also
  has `col-xs-N` keeps that width). `.table-responsive` scrolls sideways.
- **Menu:** the navbar is hidden on phones; `ng/frame/phone-menu.html`
  draws a bottom tab bar (Home, Results, Members, Records, More, and Account
  or Log in). More opens a sheet with every other menu link, for the same roles
  as the navbar (submit, stats, tools, captain tools, admin with badges);
  Account opens a small sheet (My Page, My Account, Log out). A new page in the
  navbar menu needs its link in the sheet too.
- **Tables → cards (`pc-table`):** add `pc-table` to the table (and `pc-wrap`
  to its `.table-responsive`). Each row becomes a card: `.pc-main` (the name)
  with `.pc-side` (time, date, status) on its right, then `.pc-detail` cells
  labelled with `data-label`, `.pc-line` cells on a line of their own,
  `.pc-actions` last. `th.pc-sortable` header links stay as a sort strip; a
  header without any is hidden. `.pc-empty` hides a cell, `.pc-hide` a
  column, `.pc-phone-only` / `.pc-phone-inline` show something on phones
  only. Nothing changes on desktop.
- **Filter rows on phones (`site-filters-stack`):** two filters to a row,
  each label *over* its field (never beside it, which leaves fields of
  uneven widths), every field the full width of its half and 16px. The
  search, and anything marked `.site-filters-wide`, take a row of their own
  (but see Clear above). Pair the filters that belong together (Type and Status,
  From and To) so they share a row; one with no partner gets
  `.site-filters-wide` so the pairs after it stay together (Activity Log's
  Action). A checkbox filter is `<label class="site-filters-check">` (box,
  then text: "Hide automatic"); it keeps them side by side on phones too. On
  phones the card title row wraps, its controls on a line under the title. Email Log and Activity Log use it.
- **Card rows with a date** (logs, lists of sent things): the date is the
  `.pc-side` cell, but on a phone it goes on a quiet line at the top of the
  card (`order: -1; flex: 0 0 100%`, left-aligned, 12px), the title
  (`.pc-main`) under it full width. Beside the title, a long date wraps onto
  a line of its own, pushed to the right.
- A link inside a clickable row (a card that opens something) stops the
  click (`(click)="$event.stopPropagation()"`) so it goes where it says, not
  where the row does.
- Tab rows (`.nav-tabs`) are one row that swipes sideways: each tab an icon
  (`<i class="fa … nav-tab-icon">`, phone-only) over its label, the current
  one underlined and scrolled into view, a ‹ / › over a fade at each end that
  has more (`appTabRow`, `ng/shared/tab-row.ts`). The Stats pages' row lives in
  their shared frame (`ng/frame/stats-frame.ts`):
  it stays while the pages change, its underline glides to the tab opened,
  and on a phone the page under it follows a sideways swipe, the next tab's
  page (as last seen) or a placeholder behind it. A new Stats page goes with the
  others in `ng/site/addresses.ts`, with no tab row of its own.
- Wide grids that can't become cards (records by age/year, the pace table)
  scroll sideways with a "Swipe sideways" hint. The racing calendar instead
  turns on its side on a phone (`.cal-grid-phone`: a column per month, a row
  per day), so the whole year fits.
- Stat tiles go two to a row; form fields are 16px (iOS zooms otherwise).
- Admin and captain pages follow the same rules (their tables are cards
  too). Forms in modals stack their fields; `.site-modal-footer` buttons
  wrap. Very wide tools (the result extractor's tables, the age-grading
  standards, the email template source) scroll sideways instead.
- Helpers for cards: `pc-ranked` (a rank, checkbox or swatch before the
  name: `.pc-side` stays beside the name, details start a new line) and
  `pc-stack` (the name takes its whole line).

## Checklist for restyling a page

1. Add a page class to the root (`<div class="jumbotron my-page">`) and scope
   all new Sass under it so other pages are untouched.
2. Sections → cards; titles → underlined card titles.
3. Tabs → menu; buttons → `.mcrrc-btn`; pickers → `stats-year-select`.
4. Tables → framed inside the card (rows unchanged for results lists).
5. Check that open dropdowns are not clipped.
6. Rebuild CSS/JS and look at the page at 1280px and at 390px (phone).
