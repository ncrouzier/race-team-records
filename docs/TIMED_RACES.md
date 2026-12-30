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
| Tests | `tests/timedRaces.test.js`, "timed races" in `tests/browser/behaviour.spec.js` |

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

## Not done yet

Results submitted by members, and the results extractor.
