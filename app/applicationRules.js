// What an application to the team is judged on: from config/teamRequirements.js,
// and what only the application form asks.
const teamRequirements = require('../config/teamRequirements');

// The age grade standard an application submitted on this date is judged
// on (config/teamRequirements.js), as stored on the application: the age
// grade both races should reach, and how many must be 5k or longer.
function applicationStandard(date) {
    const s = teamRequirements.standardForApplication(date);
    return { key: s.key, minAgeGrade: s.minAgeGrade, minLong: s.minLong, longMeters: s.longMeters };
}
// Races a year we ask team members to commit to (config/teamRequirements.js).
// The apply form, the review page and the emails all follow it.
const APPLICATION_RACE_COMMITMENT = teamRequirements.minRaceCount;
// How far back a submitted race can be and still count as recent.
const APPLICATION_RACE_MAX_AGE_DAYS = 365;
// Shortest distance the apply form will offer, in metres: one mile. Nothing
// sits between 1500m and the mile's 1609.34m, so the exact value only has to
// be at or below the mile to include it and above 1500 to drop the sprints.
const APPLICATION_MIN_RACE_METERS = 1609;

module.exports = {
    applicationStandard,
    APPLICATION_RACE_COMMITMENT,
    APPLICATION_RACE_MAX_AGE_DAYS,
    APPLICATION_MIN_RACE_METERS
};
