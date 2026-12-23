import { countryFlag, stateFlag } from '../../shared/flags';

// What the team did at parkruns, from every race

export interface Runner { _id: string; firstname: string; lastname: string; username: string; sex: string }
export interface Race {
    _id: string; racename: string; racedate: string;
    location?: { country?: string; state?: string } | null;
    results?: { time?: number; members?: Runner[]; ranking?: { overallrank?: number; genderrank?: number } }[];
}

export interface Flag { image: string | null; emoji: string; label: string }
export interface Parkrunner extends Runner {
    count: number; wins: number; bestTime: number | null; bestRace: Race | null; places: Map<string, Flag | null>;
}
export interface Place { name: string; count: number; members: Set<string>; flag: Flag | null }
export interface Parkruns {
    results: number; miles: string; runners: number; places: Place[];
    busiest: Parkrunner[]; tourists: Parkrunner[]; winners: Parkrunner[]; fastest: Parkrunner[];
    gatherings: { race: Race; count: number }[];
    years: { year: number; count: number }[];
}

const TOP = 10;

// "College Park parkrun #311" and "#312" are the same place
export const placeOf = (racename: string): string => racename.replace(/#\d+/g, '').trim() || racename;

function flagOf({ location }: Race): Flag | null {
    if (location?.state && location.country === 'USA') return { image: stateFlag(location.state) ?? '', emoji: '', label: location.state };
    if (location?.country) return { image: null, emoji: countryFlag(location.country), label: location.country };
    return null;
}

export function parkrunsOf(races: readonly Race[]): Parkruns {
    const runners = new Map<string, Parkrunner>(), places = new Map<string, Place>(), years = new Map<number, number>();
    const gatherings: Parkruns['gatherings'] = [];
    let total = 0;
    for (const race of races.filter(({ racename }) => racename?.toLowerCase().includes('parkrun'))) {
        const year = new Date(race.racedate).getUTCFullYear();
        years.set(year, (years.get(year) ?? 0) + 1);
        const name = placeOf(race.racename), flag = flagOf(race);
        const place = places.get(name) ?? { name, count: 0, members: new Set<string>(), flag };
        places.set(name, place);
        let here = 0;
        for (const { members, time, ranking } of race.results ?? []) {
            for (const member of members ?? []) {
                here++;
                const runner = runners.get(member._id) ?? { ...member, count: 0, wins: 0, bestTime: null, bestRace: null, places: new Map() };
                runners.set(member._id, runner);
                runner.count++;
                if (ranking?.overallrank === 1 || ranking?.genderrank === 1) runner.wins++;
                if (!runner.places.get(name)) runner.places.set(name, flag);
                if (time && (!runner.bestTime || time < runner.bestTime)) Object.assign(runner, { bestTime: time, bestRace: race });
                place.count++;
                place.members.add(member._id);
            }
        }
        total += here;
        if (here >= 2) gatherings.push({ race, count: here });
    }
    const all = [...runners.values()];
    const most = (value: (runner: Parkrunner) => number, least: number) =>
        all.filter(runner => value(runner) >= least).sort((a, b) => value(b) - value(a)).slice(0, TOP);
    return {
        results: total, miles: (total * 3.1).toFixed(1), runners: all.length,
        places: [...places.values()].sort((a, b) => b.count - a.count),
        busiest: most(runner => runner.count, 1),
        tourists: most(runner => runner.places.size, 2),
        winners: most(runner => runner.wins, 1),
        // (every one, to choose the ten fastest women from)
        fastest: all.filter(runner => runner.bestTime).sort((a, b) => a.bestTime! - b.bestTime!),
        gatherings: gatherings.sort((a, b) => b.count - a.count).slice(0, TOP),
        years: [...years].map(([year, count]) => ({ year, count })).sort((a, b) => a.year - b.year)
    };
}
