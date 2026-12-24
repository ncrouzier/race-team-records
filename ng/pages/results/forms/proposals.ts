import { Mapping, Places, Row, RowOptions, Runner, memberNamed, parsed } from '../../../shared/extraction';

// What a results page would change in a race's results, each to confirm

interface Known { members?: { _id: string }[]; time?: number | null; ranking?: Places | null }

export interface Change {
    key: 'time' | keyof Places; label: string;
    current: number | null | undefined; scraped: number;
    // Filling a blank is nearly always right, so it starts ticked; a value
    // someone may have entered by hand is not replaced without asking
    wasEmpty: boolean; apply: boolean;
}
export interface Proposal<R> { result: R; name: string; changes: Change[] }
// On the team that day, in the results, and with none on the site
export interface Addition<M> { member: M; name: string; time: number; ranking: Places; places: string; add: boolean }

const FIELDS: [Change['key'], string][] = [
    ['time', 'Time'], ['agerank', 'Age rank'], ['agetotal', 'Age total'], ['genderrank', 'Gender rank'], ['gendertotal', 'Gender total'],
    ['overallrank', 'Overall rank'], ['overalltotal', 'Overall total']
];
const isEmpty = (value: number | null | undefined): boolean => !value || value <= 0;

export function proposalsFor<R extends Known, M extends Runner>(
    table: readonly Row[], mapping: Mapping, options: RowOptions, members: readonly M[], results: readonly R[]
): { proposals: Proposal<R>[]; additions: Addition<M>[] } {
    const proposals: Proposal<R>[] = [], additions: Addition<M>[] = [];
    for (const row of table) {
        const found = parsed(row, mapping, table, options), member = found && memberNamed(found, members);
        if (!member) continue; // (not one of ours)
        const name = member.firstname + ' ' + member.lastname, { time, ranking } = found;
        const valueIn = (from: Known, key: Change['key']) => key === 'time' ? from.time : from.ranking?.[key];
        const result = results.find(one => one.members?.some(({ _id }) => _id === member._id));
        const read = FIELDS.map(([key, label]) => ({ key, label, scraped: valueIn(found, key)! })).filter(({ scraped }) => !isEmpty(scraped));
        if (!result) {
            const places = read.filter(({ key }) => key !== 'time').map(({ label, scraped }) => label + ' ' + scraped).join(', ');
            additions.push({ member, name, time, ranking, places, add: true });
            continue;
        }
        const changes = read.map(one => {
            const current = valueIn(result, one.key), wasEmpty = isEmpty(current);
            return { ...one, current, wasEmpty, apply: wasEmpty };
        }).filter(({ current, scraped, wasEmpty }) => wasEmpty || Number(current) !== Number(scraped));
        if (changes.length) proposals.push({ result, name, changes });
    }
    return { proposals, additions };
}
