# Browser tests

They open the real site in Chrome and check two things:

- **Screenshots** (`pages.spec.js`): every page, as a visitor, member, captain
  and admin, on a computer and on a phone, opens without an error and looks as
  it did before.
- **Behaviour** (`behaviour.spec.js`): logging in, searching, filtering, the
  menus and dialogs, and adding, editing and deleting.

## Running them

You need MongoDB running on this machine, Google Chrome, and a built site
(`npm run build`): the tests use what is in `public/dist`.

| Command | What it does |
|---|---|
| `npm run test:browser` | Everything |
| `npm run test:browser:update` | Takes the screenshots again: the new "how it should look" |
| `npm run test:browser:behaviour` | The behaviour tests only |

Two runs can go at the same time when one has another port: it then has its own
database and report too. The whole suite in about half the time:

```
npx playwright test -c tests/browser --project=desktop --project=phone
BROWSER_TESTS_ONLY_BEHAVIOUR=1 BROWSER_TESTS_PORT=8199 npx playwright test -c tests/browser --project=behaviour
```

Do not build or change the site's files meanwhile.

The screenshots are not in git, because they depend on the computer (its fonts
and its Chrome). **Before a change** you want to check, run
`npm run test:browser:update` on the code as it was, then make the change and
run `npm run test:browser`. For each page that looks different, the report
shows before, after and the difference: `npx playwright show-report tests/browser/report`.

## What they run on

- An invented team (`seed.js`) in a database of their own, `mcrrc_browser_tests`,
  emptied at each start. Your development database is not touched.
- A fixed date, June 15, 2027 (`clock.js`): the year with both sets of team
  requirements. `BROWSER_TESTS_NOW` sets another.
- No other sites, except for the fonts and libraries the pages load. No email
  is sent: the tests read what would have been.

`BROWSER_TESTS_REAL_DATA=1` runs the screenshots on a copy of your development
database instead. Those show real people, so keep them out of git and set
`BROWSER_TESTS_SCREENSHOTS` to a folder elsewhere. The behaviour tests need the
invented team.
