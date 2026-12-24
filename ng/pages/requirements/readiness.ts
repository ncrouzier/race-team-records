import { RaceWithResults, Requirement, Rules, Standard, TeamMember, factsByRunner } from './requirements';

// How a year's results do against the standard that everyone on the team is
// judged on once the transition is over, and what is still missing

export type Group = 'ready' | 'races' | 'agegrade' | 'both';
export const GROUPS: readonly { group: Group; label: string }[] = [
    { group: 'ready', label: 'Ready' }, { group: 'races', label: 'Need races' }, { group: 'agegrade', label: 'Need age grade' }, { group: 'both', label: 'Need both' }
];

export interface Readiness {
    member: TeamMember;
    raceCount: number;
    qualifyingCount: number;
    meetsRaces: boolean;
    meetsAgeGrade: boolean;
    meetsLong: boolean;
    group: Group;
    // Each thing in words, none when ready
    missing: string[];
    // How many races and results that is
    short: number;
}

// The first year with nobody on the old standard, and the standard then
export const goalOf = (rules: Rules): { year: number; standard: Standard } => {
    const year = rules.legacyLastYearForExisting + 1;
    return { year, standard: rules.standardFor(year, null) };
};

const some = (count: number, what: string) => count + ' more ' + what + (count === 1 ? '' : 's');

// Those of the year's list who are still on the team
export function readinessOf(rules: Rules, list: readonly Requirement[], races: readonly RaceWithResults[], year: number): Readiness[] {
    const { standard } = goalOf(rules), facts = factsByRunner(rules, races, year);
    return list.filter(({ member }) => member.memberStatus === 'current').map(({ member, raceCount }) => {
        const counts = rules.countFor(facts.get(member._id) ?? [], standard);
        const noRaces = Math.max(0, rules.minRaceCount - raceCount);
        // A long one counts as one of the results too
        const noLong = Math.max(0, standard.minLong - counts.longQualifyingCount);
        const noResults = Math.max(noLong, standard.minQualifying - counts.qualifyingCount);
        const long = !noLong ? '' : noLong === noResults ? ', 5k or longer' : ' (' + (noLong === 1 ? 'one' : noLong) + ' 5k or longer)';
        return {
            member, raceCount, qualifyingCount: counts.qualifyingCount,
            meetsRaces: !noRaces, meetsAgeGrade: rules.meetsStandard(counts, standard), meetsLong: !noLong,
            group: noRaces ? noResults ? 'both' : 'races' : noResults ? 'agegrade' : 'ready',
            missing: [...noRaces ? [some(noRaces, 'race')] : [], ...noResults ? [some(noResults, 'result') + ' at ' + standard.minAgeGrade + '%+' + long] : []],
            short: noRaces + noResults
        };
    });
}

// ---- Sorting ----

export type ReadyColumn = 'lastname' | 'raceCount' | 'qualifyingCount' | 'missing';
export interface ReadySort { by: ReadyColumn; up: boolean }

export const FIRST_READY_SORT: ReadySort = { by: 'missing', up: true };

// A click on a column's title: the most first for counts, then the other way
export const sortReady = (sort: ReadySort, by: ReadyColumn): ReadySort =>
    ({ by, up: sort.by === by ? !sort.up : by === 'lastname' || by === 'missing' });

const byName = (a: Readiness, b: Readiness) =>
    (a.member.lastname || '').localeCompare(b.member.lastname || '') || (a.member.firstname || '').localeCompare(b.member.firstname || '');
const groupAt = ({ group }: Readiness) => GROUPS.findIndex(one => one.group === group);
const ORDERS: Record<ReadyColumn, (a: Readiness, b: Readiness) => number> = {
    lastname: byName,
    raceCount: (a, b) => a.raceCount - b.raceCount,
    qualifyingCount: (a, b) => a.qualifyingCount - b.qualifyingCount || Number(a.meetsLong) - Number(b.meetsLong),
    // In the order of the groups, the closest first
    missing: (a, b) => groupAt(a) - groupAt(b) || a.short - b.short
};

// (by name between equals, either way)
export const sortedReady = (list: readonly Readiness[], { by, up }: ReadySort): Readiness[] =>
    [...list].sort((a, b) => ORDERS[by](a, b) * (up ? 1 : -1) || byName(a, b));
