import { Day, dayOf, today } from '../shared/days';
import { timeOf } from './typed';

// What an applicant to the team answers, apart from its look (application-form.ts).
// The server checks it all again (app/routes.js).

export interface Distance {
    _id: string;
    name: string;
    surface: string;
    meters: number;
}

// Those in force today (config/teamRequirements.js)
export interface Rules {
    minAgeGrade: number;
    // How many of the two races must be of longMeters (5k) or more
    minLong: number;
    longMeters: number;
    // Races a year
    commitment: number;
    // How old a race can be, in days
    maxAgeDays: number;
}

export interface Race {
    racename: string;
    racedate: string;
    racetype: string;
    time: string;
    link: string;
}

export interface Applicant {
    firstname: string;
    lastname: string;
    email: string;
    sex: string;
    dateofbirth: string;
    motivation: string;
    // null: not answered yet
    isClubMember: boolean | null;
    committedToRaces: boolean | null;
}

const MS_PER_DAY = 86400000;

// When the races can be
export interface Days {
    oldest: Day;
    today: Day;
}

// What is wrong, by the id of its field ('racename-0' for the first race)
export type Problems = Record<string, string>;

export const emptyRace = (): Race => ({ racename: '', racedate: '', racetype: '', time: '', link: '' });

export const emptyApplicant = (): Applicant => ({
    firstname: '', lastname: '', email: '', sex: '', dateofbirth: '', motivation: '', isClubMember: null, committedToRaces: null
});

// The visitor's own today. A race counts from midnight UTC of its day, and the
// server wants that less than maxAgeDays ago.
export const daysFor = (maxAgeDays: number, now = new Date()): Days => ({
    oldest: dayOf(new Date(now.getTime() - (maxAgeDays - 1) * MS_PER_DAY)) ?? '',
    today: today(now)
});

export const distanceOf = (id: string, distances: readonly Distance[]): Distance | undefined => distances.find(({ _id }) => _id === id);

// The two races are at different distances, and 5k on the road is the same one
// as 5000m on a track: what the other race has is not offered
export function offered(distances: readonly Distance[], other: Race): readonly Distance[] {
    const taken = distanceOf(other.racetype, distances);
    return taken ? distances.filter(({ meters }) => meters !== taken.meters) : distances;
}

// Both distances are picked, and too few of them are long enough
export function lacksLongRace(races: readonly Race[], distances: readonly Distance[], { minLong, longMeters }: Rules): boolean {
    const picked = races.map(({ racetype }) => distanceOf(racetype, distances));
    return picked.every(Boolean) && picked.filter(distance => distance && distance.meters >= longMeters).length < minLong;
}

export function problemsOf(applicant: Applicant, races: readonly Race[], distances: readonly Distance[], rules: Rules, { oldest, today }: Days): Problems {
    const problems: Problems = {};
    const check = (field: string, good: unknown, problem: string) => { if (!good) problems[field] ??= problem; };

    check('clubmember', applicant.isClubMember !== null, 'Please tell us whether you are a current MCRRC club member.');
    check('firstname', applicant.firstname.trim(), 'Please enter your first name.');
    check('lastname', applicant.lastname.trim(), 'Please enter your last name.');
    check('email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(applicant.email.trim()), 'Please enter a valid email address.');
    check('sex', applicant.sex, 'Please select your gender.');
    check('dob', applicant.dateofbirth, 'Please enter your date of birth.');
    races.forEach(({ racename, racedate, racetype, time }, i) => {
        check('racename-' + i, racename.trim(), 'Please enter the race name.');
        check('racedate-' + i, racedate, 'Please enter the race date.');
        check('racedate-' + i, racedate >= oldest, 'Must be within the last ' + rules.maxAgeDays + ' days.');
        check('racedate-' + i, racedate <= today, 'Can\'t be in the future.');
        check('racetype-' + i, racetype, 'Please select the distance.');
        check('racetype-' + i, !lacksLongRace(races, distances, rules), 'At least one of your two races must be 5k or longer.');
        check('time-' + i, timeOf(time), 'Enter a valid finish time — type the digits, e.g. 4230 for 42:30 (minutes and seconds must be under 60).');
    });
    check('committed', applicant.committedToRaces !== null, 'Please answer whether you can commit to ' + rules.commitment + ' races a year.');
    check('motivation', applicant.motivation.trim(), 'Please tell us why you want to join the team.');
    return problems;
}

// What the server is sent
export const applicationOf = (applicant: Applicant, races: readonly Race[]): object => ({
    ...applicant,
    firstname: applicant.firstname.trim(),
    lastname: applicant.lastname.trim(),
    email: applicant.email.trim(),
    races: races.map(({ racename, racedate, racetype, time, link }) => ({
        racename: racename.trim(), racedate, racetype_id: racetype, timeCentiseconds: timeOf(time), resultlink: link.trim()
    }))
});
