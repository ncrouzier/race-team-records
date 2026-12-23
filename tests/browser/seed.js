// The data the browser tests run on: an invented team, the same on every run.
// Nobody here is real. Written straight to the collections; the achievements,
// personal bests and stats are then worked out by the site's own code
// (server.js here), as after real saves.

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const PASSWORD = 'browser-tests';

// Ids that are the same on every run: kind (2 hex digits) and number
const id = (kind, n) => new mongoose.Types.ObjectId(kind + n.toString(16).padStart(22, '0'));
const day = text => new Date(text + 'T00:00:00.000Z');

// Numbers that look random but never change
function sequence(seed) {
    let state = seed;
    return () => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return state / 2147483648;
    };
}

const RACETYPES = [
    // name, surface, meters, variable, age graded
    ['5k', 'road', 5000, false, true],
    ['10k', 'road', 10000, false, true],
    ['10 miles', 'road', 16093.4, false, true],
    ['Half Marathon', 'road', 21097.494, false, true],
    ['Marathon', 'road', 42194.988, false, true],
    ['8k', 'road', 8000, false, true],
    ['1 mile', 'track', 1609.34, false, true],
    ['3000m', 'track', 3000, false, true],
    ['10k', 'trail', 10000, false, false],
    ['50k', 'ultra', 50000, false, false],
    ['Odd trail distance', 'trail', undefined, true, false],
    ['Multisport', 'multiple', undefined, true, false]
].map((t, i) => ({
    _id: id('a1', i + 1), name: t[0], surface: t[1], meters: t[2], miles: t[2] && t[2] / 1609.344,
    isVariable: t[3], hasAgeGradedInfo: t[4], createdAt: day('2015-01-01'), updatedAt: day('2015-01-01')
}));

// first, last, sex, born, joined, left, speed (1 is the age group's best).
// Robin's birthday is the day of the tests.
const PEOPLE = [
    ['Robin', 'Ashdown', 'Female', '1988-06-15', '2019-03-01', null, 0.78],
    ['Marco', 'Bellweather', 'Male', '1985-02-11', '2018-01-15', null, 0.80],
    ['Tess', 'Calloway', 'Female', '1979-09-30', '2017-05-01', null, 0.83],
    ['Ivo', 'Drummond', 'Male', '1972-12-05', '2016-01-01', null, 0.76],
    ['Nadia', 'Everhart', 'Female', '1995-04-22', '2021-07-01', null, 0.74],
    ['Owen', 'Fairbanks', 'Male', '1990-08-18', '2022-02-01', null, 0.73],
    ['Lucia', 'Grantham', 'Female', '1966-01-27', '2015-06-01', null, 0.86],
    ['Pavel', 'Holloway', 'Male', '1962-10-09', '2015-01-01', null, 0.81],
    ['Zoë', 'Irvington', 'Female', '1999-03-14', '2027-01-10', null, 0.77],
    ['Desmond', 'Jessup', 'Male', '1993-11-02', '2027-02-01', null, 0.71],
    ['Greta', 'Kingsley', 'Female', '1983-07-07', '2016-04-01', '2024-12-31', 0.75],
    ['Felix', 'Lattimore', 'Male', '1977-05-19', '2015-09-01', '2023-06-30', 0.79]
];

const RACE_NAMES = [
    // name, race type index, month-day, state, country, club race, years
    ['Cherry Pit 5K', 0, '04-10', 'MD', 'USA', true, [2022, 2023, 2024, 2025, 2026, 2027]],
    ['Pikes Creek 10K', 1, '04-25', 'MD', 'USA', false, [2022, 2023, 2024, 2025, 2026, 2027]],
    ['Tidewater 10 Miler', 2, '03-29', 'DC', 'USA', false, [2023, 2024, 2025, 2026, 2027]],
    ['Lakeside Half Marathon', 3, '09-19', 'VA', 'USA', false, [2022, 2023, 2024, 2025, 2026]],
    ['Harbor City Marathon', 4, '10-17', 'MD', 'USA', false, [2022, 2023, 2024, 2025, 2026]],
    ['Turkey Chase 8K', 5, '11-25', 'MD', 'USA', true, [2022, 2023, 2024, 2025, 2026]],
    ['Midsummer Mile', 6, '06-05', 'MD', 'USA', true, [2023, 2024, 2025, 2026, 2027]],
    ['Winter Track Series', 7, '01-20', 'MD', 'USA', true, [2024, 2025, 2026, 2027]],
    ['Seneca Trail 10K', 8, '05-15', 'MD', 'USA', false, [2023, 2025, 2026, 2027]],
    ['Blue Ridge 50K', 9, '08-14', 'PA', 'USA', false, [2024, 2026]],
    ['Muddy Paws Trail Run', 10, '02-21', 'WV', 'USA', false, [2025, 2026, 2027]],
    ['Bay Triathlon', 11, '07-11', 'DE', 'USA', false, [2025, 2026]],
    ['Berlin Lights 10K', 1, '05-30', null, 'DEU', false, [2025, 2027]]
];

// Made up, but shaped like the real tables: the best time in seconds for a
// distance, slower for the young and the old
function ageGradings() {
    const DISTANCES = {
        road: { '5k': 5, '6k': 6, '4 miles': 6.437, '8k': 8, '5 miles': 8.047, '10k': 10, '12k': 12, '15k': 15, '10 miles': 16.093,
            '20k': 20, 'half marathon': 21.097, '25k': 25, '30k': 30, 'marathon': 42.195, '50k': 50, '50 miles': 80.467, '100k': 100 },
        track: { '100m': 0.1, '200m': 0.2, '400m': 0.4, '800m': 0.8, '1000m': 1, '1500m': 1.5, '1 mile': 1.609, '2000m': 2, '3000m': 3,
            '2 miles': 3.219, '5000m': 5, '10000m': 10 }
    };
    const rows = [];
    let n = 0;
    [['road', '2015'], ['road', '2020'], ['road', '2025'], ['track', '2005'], ['track', '2023']].forEach(([type, version]) => {
        ['male', 'female'].forEach(sex => {
            for (let age = 5; age <= 100; age++) {
                const factor = 1 + (age < 20 ? (20 - age) * 0.02 : 0) + (age > 32 ? Math.pow(age - 32, 1.45) * 0.0016 : 0);
                const row = { _id: id('a2', ++n), type, version, sex, age };
                Object.entries(DISTANCES[type]).forEach(([name, km]) => {
                    row[name] = Math.round(155 * Math.pow(km, 1.06) * factor * (sex === 'female' ? 1.11 : 1));
                });
                rows.push(row);
            }
        });
    });
    return rows;
}

function ageOn(born, date) {
    const years = date.getUTCFullYear() - born.getUTCFullYear();
    const before = date.getUTCMonth() < born.getUTCMonth() ||
        (date.getUTCMonth() === born.getUTCMonth() && date.getUTCDate() < born.getUTCDate());
    return before ? years - 1 : years;
}

function build() {
    const random = sequence(20270615);
    const gradings = ageGradings();
    const bestTime = {};
    gradings.forEach(g => { bestTime[[g.type, g.version, g.sex, g.age].join()] = g; });

    const members = PEOPLE.map((p, i) => ({
        _id: id('b1', i + 1), firstname: p[0], lastname: p[1], sex: p[2], dateofbirth: day(p[3]),
        username: (p[0] + p[1]).toLowerCase().normalize('NFD').replace(/[^a-z]/g, ''),
        alternateFullNames: [], achievements: [], personalBests: [],
        membershipDates: [p[5] ? { start: day(p[4]), end: day(p[5]) } : { start: day(p[4]) }],
        memberStatus: p[5] ? 'past' : 'current',
        bio: i % 4 === 3 ? undefined : '<span class="bold">Occupation: </span>Lighthouse keeper<br>\n' +
            '<span class="bold">Hometown: </span>Port ' + p[1] + '<br>\n' +
            '<span class="bold">Favorite race: </span><a href="https://example.com/race" target="_blank">' + RACE_NAMES[i][0] + '</a><br>',
        createdAt: day(p[4]), updatedAt: day(p[4])
    }));
    const inResult = m => ({
        _id: m._id, firstname: m.firstname, lastname: m.lastname, username: m.username, sex: m.sex, dateofbirth: m.dateofbirth
    });

    const races = [];
    RACE_NAMES.forEach(r => r[6].forEach(year => races.push({
        _id: id('c1', races.length + 1), racename: r[0], racetype: RACETYPES[r[1]], racedate: day(year + '-' + r[2]), order: 0,
        isMultisport: RACETYPES[r[1]].name === 'Multisport', clubRace: r[5],
        distanceName: RACETYPES[r[1]].name === 'Multisport' ? 'Sprint' : RACETYPES[r[1]].isVariable ? '7.3 miles' : undefined,
        location: { country: r[4], state: r[3] }, achievements: [], customOptions: [], photoLinks: [],
        createdAt: day(year + '-' + r[2]), updatedAt: day(year + '-' + r[2])
    })));

    const results = [];
    races.forEach(race => {
        members.forEach((member, m) => {
            const joined = member.membershipDates[0].start, left = member.membershipDates[0].end;
            if (race.racedate < joined || (left && race.racedate > left) || random() < 0.42) return;
            const age = ageOn(member.dateofbirth, race.racedate);
            const type = race.racetype, year = race.racedate.getUTCFullYear();
            const version = type.surface === 'track' ? (year < 2023 ? '2005' : '2023') : (year < 2020 ? '2015' : year < 2025 ? '2020' : '2025');
            const table = bestTime[[type.surface === 'track' ? 'track' : 'road', version, member.sex.toLowerCase(), age].join()];
            const km = (type.meters || 11750) / 1000;
            const best = type.hasAgeGradedInfo ? table[type.name.toLowerCase()] : 190 * Math.pow(km, 1.06);
            const time = Math.round(best / (PEOPLE[m][6] - 0.03 + random() * 0.06)) * 100;
            const total = 80 + Math.floor(random() * 900);
            const overall = 1 + Math.floor(random() * 60);
            const gender = 1 + Math.floor(overall / 2);
            const isOpen = age < 40;
            results.push({
                _id: id('d1', results.length + 1), race, members: [inResult(member)],
                time: race.isMultisport ? 510000 + m * 6100 : time,
                ranking: {
                    agerank: 1 + Math.floor(gender / 6), agetotal: Math.ceil(total / 10), genderrank: gender,
                    gendertotal: Math.ceil(total / 2), overallrank: overall, overalltotal: total
                },
                agegrade: type.hasAgeGradedInfo ? Number((best / (time / 100) * 100).toFixed(2)) : undefined,
                legs: race.isMultisport ? [
                    { order: 0, legName: 'Swim', legType: 'swim', time: 90000, meters: 750, miles: 0.47, distanceName: '750m' },
                    { order: 1, legName: 'Bike', legType: 'bike', time: 270000, meters: 20000, miles: 12.4, distanceName: '20k' },
                    { order: 2, legName: 'Run', legType: 'run', time: 150000 + m * 6100, meters: 5000, miles: 3.1, distanceName: '5k' }
                ] : [],
                category: isOpen ? 'Open' : 'Master', isRecordEligible: true, is_accepted: false, achievements: [], customOptions: [],
                comments: results.length % 17 === 3 ? 'Windy on the <b>second</b> lap' : undefined,
                resultlink: results.length % 3 === 0 ? 'https://example.com/results/' + results.length : undefined,
                createdAt: race.racedate, updatedAt: race.racedate
            });
        });
    });

    const users = [
        { _id: id('e1', 1), username: 'adminuser', email: 'admin@example.com', role: 'admin', enabled: true, member: members[1]._id },
        { _id: id('e1', 2), username: 'captainuser', email: 'captain@example.com', role: 'captain', enabled: true, member: members[2]._id },
        { _id: id('e1', 3), username: 'memberuser', email: 'member@example.com', role: 'user', enabled: true, member: members[0]._id },
        { _id: id('e1', 4), username: 'waitinguser', email: 'waiting@example.com', role: 'user', enabled: false }
    ].map(u => Object.assign(u, {
        password: bcrypt.hashSync(PASSWORD, 4), createdAt: day('2026-01-05'), updatedAt: day('2026-01-05'),
        lastLogin: day('2027-06-10'), lastActive: day('2027-06-12'), lastSeenActivityLogAt: day('2027-06-13')
    }));
    const by = u => ({ _id: u._id, username: u.username });
    const person = m => ({ _id: m._id, firstname: m.firstname, lastname: m.lastname });
    const raceRef = r => ({ _id: r._id, racename: r.racename, racedate: r.racedate });
    const clubRaces = races.filter(r => r.clubRace);
    const pastRace = races.find(r => r.racename === 'Pikes Creek 10K' && r.racedate.getUTCFullYear() === 2027);
    const pastResult = results.find(r => r.race === pastRace);

    return {
        racetypes: RACETYPES,
        agegradings: gradings,
        members, races, results, users,
        systeminfos: [{
            _id: id('f1', 1), name: 'mcrrc', resultUpdate: day('2027-06-01'), raceUpdate: day('2027-06-01'), racetypeUpdate: day('2027-06-01'),
            memberUpdate: day('2027-06-01'), volunteerJobUpdate: day('2027-06-01'), seriesUpdate: day('2027-06-01'),
            memberProfileUpdate: day('2027-06-01'), createdAt: day('2015-01-01'), updatedAt: day('2027-06-01')
        }],
        raceseries: RACE_NAMES.map((r, i) => {
            const editions = races.filter(race => race.racename === r[0]);
            return {
                _id: id('f2', i + 1), name: r[0], racetype: RACETYPES[r[1]], rejected: [], distinctFrom: [],
                races: editions.map((race, n) => ({
                    // The newest edition of the first two waits for an admin
                    race: race._id, status: i < 2 && n === editions.length - 1 ? 'suggested' : 'confirmed',
                    reason: 'Same name and distance', suggestedAt: day('2027-05-01'), confirmedAt: day('2027-05-01'), confirmedBy: 'adminuser'
                })),
                createdAt: day('2027-05-01'), updatedAt: day('2027-05-01')
            };
        }),
        volunteerjobs: Array.from({ length: 14 }, (_, i) => {
            const race = clubRaces[(i * 5) % clubRaces.length], m = members[i % 9];
            return {
                _id: id('f3', i + 1), member: inResult(m), jobDate: race.racedate, race: raceRef(race), eventName: race.racename,
                // Each a different number of times: they are offered most common first
                description: ['Water stop', 'Finish line', 'Course marshal', 'Packet pickup'][[0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 3][i]],
                createdAt: race.racedate, updatedAt: race.racedate
            };
        }),
        correctionrequests: [{
            _id: id('f4', 1), result: pastResult._id, race: raceRef(pastRace), sender: { user: by(users[2]), member: person(members[0]) },
            runners: [person(pastResult.members[0])],
            changes: [{ field: 'time', label: 'Time', from: pastResult.time, to: pastResult.time - 700, raceWide: false }],
            note: 'The gun time was entered.', status: 'open', savedKinds: [], createdAt: day('2027-06-12'), updatedAt: day('2027-06-12')
        }],
        resultsubmissions: [{
            _id: id('f5', 1), member: person(members[4]), racename: 'Riverbend 5K', racedate: day('2027-06-06'),
            location: { country: 'USA', state: 'MD' }, racetype: RACETYPES[0], time: 121500,
            ranking: { agerank: 2, agetotal: 40, overallrank: 18, overalltotal: 400 }, resultlink: 'https://example.com/riverbend',
            comments: 'First race back.', status: 'pending', createdAt: day('2027-06-11'), updatedAt: day('2027-06-11')
        }],
        volunteersubmissions: [{
            _id: id('f6', 1), member: person(members[5]), eventName: 'Midsummer Mile', jobDate: day('2027-06-05'), description: 'Timing',
            status: 'pending', createdAt: day('2027-06-10'), updatedAt: day('2027-06-10')
        }],
        teamapplications: ['pending', 'approved'].map((status, i) => ({
            _id: id('f7', i + 1), firstname: ['Hollis', 'Maren'][i], lastname: ['Quillfeather', 'Stroud'][i],
            email: ['hollis', 'maren'][i] + '@example.com', sex: ['male', 'female'][i], dateofbirth: day('1991-05-0' + (i + 1)),
            races: [0, 1].map(n => ({
                racename: RACE_NAMES[n][0], racedate: day('2027-04-1' + n), racetype: RACETYPES[n], timeCentiseconds: 104000 + n * 112000,
                agegrade: 74.5 - n * 3.1, resultlink: 'https://example.com/r' + n
            })),
            standard: { key: '2027', minAgeGrade: 72, minLong: 1, longMeters: 5000 },
            motivation: 'I like running with other people.', committedToRaces: true, isClubMember: true, status,
            reviewedByUsername: i ? 'captainuser' : undefined, reviewedAt: i ? day('2027-06-02') : null,
            createdAt: day('2027-06-0' + (i + 1)), updatedAt: day('2027-06-0' + (i + 1))
        })),
        compraceforms: [{
            _id: id('f8', 1), uniqueId: 'browsertest1', title: 'Lakeside Half comp entries', description: '<p>Two free entries.</p>',
            race: { racename: 'Lakeside Half Marathon', racedate: day('2027-09-19'), racetype: RACETYPES[3] }, createdBy: users[1]._id,
            isOpen: true, closesAt: null, numComps: 2, numDiscounts: 1, resultsLookbackMonths: 24, createdAt: day('2027-06-01'), updatedAt: day('2027-06-01')
        }],
        compraceformresponses: [{
            _id: id('f9', 1), form: id('f8', 1), user: users[2]._id, member: members[0]._id, projectedTimeCentiseconds: 560000,
            projectedAgeGrade: 77.1, comments: 'Aiming for a PB', submittedAt: day('2027-06-03')
        }],
        hostedpages: [{
            _id: id('fa', 1), slug: 'handbook', title: 'Team handbook', description: 'How the team works', access: 'members', published: true,
            trusted: false, showBanner: true, filename: 'handbook.html', html: '<html><head></head><body><h1>Handbook</h1></body></html>', size: 60,
            createdBy: by(users[0]), updatedBy: by(users[0]), createdAt: day('2027-01-01'), updatedAt: day('2027-01-01')
        }],
        activitylogs: [
            ['bio_edit', 'Updated bio for Robin Ashdown', { oldValue: '<b>Runs</b> slowly', newValue: '<b>Runs</b> quickly' }],
            ['user_signup', 'New account awaiting approval: waitinguser (waiting@example.com)', { email: 'waiting@example.com' }],
            ['result_submitted', 'Nadia Everhart submitted a result: Riverbend 5K', {}]
        ].map((a, i) => ({
            _id: id('fb', i + 1), user: users[2]._id, username: 'memberuser', action: a[0], description: a[1], targetType: 'member',
            targetName: 'Robin Ashdown', metadata: a[2], seenBy: [], createdAt: new Date(day('2027-06-12').getTime() + i * 86400000)
        })),
        emaillogs: [{
            _id: id('fc', 1), kind: 'application.approval', audience: 'captain', from: { name: 'Team', address: 'team@example.com' },
            to: [{ address: 'maren@example.com' }], cc: [], bcc: [], subject: 'Welcome to the team', html: '<p>Welcome, <b>Maren</b>!</p>',
            status: 'sent', sentBy: { username: 'captainuser' }, createdAt: day('2027-06-02')
        }]
    };
}

module.exports = { build, id, PASSWORD };
