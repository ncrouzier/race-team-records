# Timed races

In a "3 hours" or "24 hours" race, everyone runs for the same time and the result is the distance.

## For admins

**A new kind of race.** On the Race Types page, add a type for each duration and surface: name it "24 hours", pick
*Timed race* and give how long it lasts. *Distance varies* is for the types where each race has its own distance
("Odd trail distance").

**A result.** Pick that race type: the form asks for the miles or the kilometers. The time fills in by itself;
change it only for someone who stopped before the end.

**A race already on the site as an odd distance.** Edit the race and pick the timed type. Each result starts from the
distance the race had, and its results list has a *Miles* column to correct them. Its series, if it was one of odd
distances, becomes a series of that duration: edit its other races the same way, or they show as another distance.

**A result sent by its runner.** The *Submit a result* page lists the timed races with the other distances, and asks how
far they ran instead of their time. On the Result Submissions page, *Create result* fills in the form with it.

**A whole race, with the Result Extractor.** Load the results page and pick the timed race type (it is suggested when the
title says "24 hour" or "3hrs"): the column with the distances is found, as miles unless the page says kilometers. Look
at the numbers: UltraSignup never says what they are. If they are kilometers, change it above that column to
*Kilometers run*. Some are neither: Pemberton 24 gives points, and Farm Park 2023 adds hundredths to rank the ties
(15.39 for three laps of 5.1 miles, 15.3). Correct those by hand. An UltraSignup address works as it is. *Retrieve results from a link*, in the race form, reads
distances too.

**A race with no set duration**, such as a backyard ultra, stays an odd distance.

## Rules

- The farthest is the best; for the same distance, the shorter time.
- No age grade: the tables only have fixed distances. The race counts toward the races of the year, but not as an
  age grade result.
- A race series of timed races ranks by distance, and head to head compares the miles.
- **Personal bests and team records** are the farthest, one for each duration and surface: 24 hours on a track and on a
  trail are apart. Open and Masters, men and women, as for any distance.
- Only a runner alone holds a record: a relay team's distance is not compared with theirs.
- Not in the records by age or by year, whose tables are by distance, nor in the chart of all the team's times.

**When a best or a record is missing**, open the race type, *Edit race type*, and save it: its bests and records are
worked out again.

## In the code

| What | Where |
|---|---|
| `duration` of a race type, in hundredths of a second | `app/models/racetype.js` |
| `miles` and `meters` of a result, only at a timed race | `app/models/result.js` |
| The rules, for the server and the pages | `app/timedRaces.js` |
| The same for the pages, with the texts | `ng/shared/timed.ts` |
| What a runner sends | `clean` and `ranText` in `app/resultSubmissions.js`, `ng/pages/submit/` |
| Distances in a results page | `mappedFor` and `parsed` in `ng/shared/extraction.ts` |
| UltraSignup's results | `app/ultrasignup.js` |
| Tests | `tests/timedRaces.test.js`, `tests/ultrasignup.test.js`, "timed races" in `tests/browser/behaviour.spec.js` |

- A timed type is also `isVariable`: what leaves out odd distances (age grades, records by age) leaves these out too.
  Where results are ranked, ask `comparable(racetype)` instead: a set distance or a timed race.
- Rank with `bestFirst(racetype)`, never by comparing times: it is below 0 when the first is better, 0 for equals.
- `miles` is stored beside `time` in a personal best (`personalBests` of a member) and in the value of the `pb` and
  `teamRecord` achievements, at a timed race only: `performanceText` shows the one or the other.
- Editing a timed race type, or making one of another type, works out its bests and records again
  (`recountTimed`, `app/raceTypeRoutes.js`).
- Check the type before reading `result.miles` as someone's distance: in the race list (`/api/raceinfos`), it is the
  race's own length for any other race. `milesRun(result, racetype)` does it.
- Show a result with `resultText(result, racetype)`, never `timeText(result.time)`, and a race's distance with
  `raceDistance(race)`.
- Editing a race copies it onto its results (`app/raceRoutes.js`) without touching their distances.
- Reading a results page, a row of a timed race needs a distance, not a time. A time given is kept when it is shorter
  than the race ("23:41" is hours and minutes when nobody runs that fast); else it is the race's.
- UltraSignup's feed has the distance in the field of the time. Its age groups are given with the sex added, since places
  are counted in them.
