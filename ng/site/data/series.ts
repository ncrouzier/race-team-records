import { Injectable, inject } from '@angular/core';
import raceSeriesStats from '../../../app/raceSeriesStats.js';
import memberRaceCounts from '../../../app/memberRaceCounts.js';
import { Requests } from '../requests';
import { KeptData } from './kept-data';
import { Lists, Row } from './lists';

const MIN_PUBLIC_EDITIONS = 2;

// The index: each series, and which races are editions of it
interface Series { _id: string; name: string; racetype?: Row; parkrun?: boolean; editions: { raceId: string; offDistance?: boolean }[] }

interface Context { index: Series[]; races: Row[]; raceById: Map<string, Row>; seriesOfRace: Map<string, Series> }

const year = (race: Row): number => new Date(race['racedate']).getUTCFullYear();
const allClubRaces = (races: Row[]): boolean => races.length > 0 && races.every(race => race['clubRace']);
const editionRaces = (series: Series, { raceById }: Context): Row[] => series.editions.map(({ raceId }) => raceById.get(raceId)).filter(race => !!race);
const mainLocation = (races: Row[]) => raceSeriesStats.mainLocation(races);

function publicRace(race: Row): Row {
    const { racetype: type, location } = race;
    return {
        _id: race['_id'], racename: race['racename'], racedate: race['racedate'],
        distanceName: race['distanceName'], isMultisport: race['isMultisport'],
        racetype: type ? { name: type.name, surface: type.surface, isVariable: type.isVariable, miles: type.miles, duration: type.duration } : null,
        location: location ? { country: location.country, state: location.state } : null,
        clubRace: !!race['clubRace']
    };
}

// A race's results as the shared stats read them: with their race and its distance on each
function resultsOf(race: Row): Row[] {
    const { name, surface, duration } = race['racetype'] || {};
    return (race['results'] || []).map((r: Row) => ({
        _id: r['_id'], time: r['time'], miles: r['miles'], agegrade: r['agegrade'], ranking: r['ranking'], members: r['members'] || [],
        race: { _id: race['_id'], racetype: { name, surface, duration } }
    }));
}

class Averages {
    private readonly sums = new Map<string, { sum: number; n: number }>();
    add(key: string, value: number): void {
        const total = this.sums.get(key) ?? { sum: 0, n: 0 };
        total.sum += value;
        total.n++;
        this.sums.set(key, total);
    }
    map(): Map<string, { avg: number; n: number }> { return new Map([...this.sums].map(([key, { sum, n }]) => [key, { avg: sum / n, n }])); }
}

// The race series that visitors see, worked out here when this browser has the
// race list, with the code the server's /api/series endpoints share
// (app/raceSeriesStats.js, app/memberRaceCounts.js); else those are asked, and
// answer the same. One page is never worth downloading the whole list for.
@Injectable({ providedIn: 'root' })
export class SeriesData {
    private readonly requests = inject(Requests);
    private readonly lists = inject(Lists);
    private readonly index = inject(KeptData).list<Series[]>({
        name: 'series', follows: ['series'], store: 'series', key: 'index', fetch: () => this.requests.get('/api/series/index')
    });

    all(): Promise<unknown> {
        return this.here(context => context.index.map(series => {
            const races = editionRaces(series, context), years = races.map(year);
            return {
                _id: series._id, name: series.name, clubRace: allClubRaces(races),
                racetype: series.racetype ? series.racetype['name'] : '',
                editions: races.length,
                firstYear: years.length ? Math.min(...years) : null,
                lastYear: years.length ? Math.max(...years) : null,
                location: mainLocation(races),
                results: races.reduce((n, race) => n + (race['results'] || []).length, 0)
            };
        }).filter(({ editions }) => editions >= MIN_PUBLIC_EDITIONS).sort((a, b) => a.name.localeCompare(b.name)), '/api/series');
    }

    // (one the index does not know may still be there, just confirmed say: the
    // server has the last word, 404 included)
    one(id: string): Promise<unknown> {
        return this.here(context => {
            const series = context.index.find(({ _id }) => _id === id), races = series ? editionRaces(series, context) : [];
            if (!series || races.length < MIN_PUBLIC_EDITIONS) throw new Error('not found');
            const offDistance = new Map(series.editions.map(edition => [edition.raceId, !!edition.offDistance]));

            // Each member's usual age grade, from their solo results elsewhere:
            // by distance and surface, and by surface
            const { distanceKey, surfaceKey, seriesStats } = raceSeriesStats;
            const byDistance = new Averages(), bySurface = new Averages(), inSeries = new Set(races.map(race => race['_id']));
            for (const race of context.races) {
                if (inSeries.has(race['_id'])) continue;
                const type = race['racetype'] || {};
                for (const { members, agegrade } of race['results'] || []) {
                    if (members?.length !== 1 || !(agegrade > 0)) continue;
                    byDistance.add(distanceKey(members[0]._id, type), agegrade);
                    bySurface.add(surfaceKey(members[0]._id, type), agegrade);
                }
            }
            return {
                _id: series._id, name: series.name, clubRace: allClubRaces(races),
                racetype: series.racetype,
                location: mainLocation(races),
                stats: seriesStats({
                    editions: races.map(race => ({ race: publicRace(race), offDistance: !!offDistance.get(race['_id']) })),
                    results: races.flatMap(resultsOf),
                    usualAgeGrades: { byDistance: byDistance.map(), bySurface: bySurface.map() }
                })
            };
        }, '/api/series/' + id);
    }

    // The series a race is an edition of, or null
    ofRace(raceId: string): Promise<unknown> {
        return this.here(context => {
            const series = context.seriesOfRace.get(raceId);
            if (!series) return null;
            const races = editionRaces(series, context).sort((a, b) =>
                +new Date(a['racedate']) - +new Date(b['racedate']) || (a['order'] || 0) - (b['order'] || 0));
            if (races.length < MIN_PUBLIC_EDITIONS) return null;
            const at = races.findIndex(race => race['_id'] === raceId);
            const edition = (race?: Row) => race ? { _id: race['_id'], racename: race['racename'], racedate: race['racedate'] } : null;
            return {
                _id: series._id, name: series.name, clubRace: allClubRaces(races), editions: races.length,
                previous: edition(races[at - 1]), next: edition(races[at + 1])
            };
        }, '/api/series/by-race/' + raceId);
    }

    teamStats(noParkruns: boolean): Promise<unknown> {
        return this.here(({ index, races, raceById }) => raceSeriesStats.teamSeriesStats({
            seriesList: index.filter(({ parkrun }) => !noParkruns || !parkrun).map(({ _id, name, racetype, editions }) => ({
                _id, name, racetype,
                editions: editions.filter(({ raceId }) => raceById.has(raceId)).map(({ raceId, offDistance }) => ({ raceId, year: year(raceById.get(raceId)!), offDistance }))
            })),
            results: races.flatMap(resultsOf)
        }), '/api/series/stats', noParkruns ? { parkrun: 'exclude' } : {});
    }

    // Who ran the most club races, in a year or ever (the races themselves say
    // which are: no need for the index)
    async clubRaces(inYear: number | null): Promise<unknown> {
        const races = await this.lists.racesHere().catch(() => null), one = inYear && inYear > 1900 ? inYear : null;
        if (!races?.length) return this.requests.get('/api/series/club-participation', { year: one });
        const byMember = new Map<string, { member: Row; races: Set<string> }>(), clubRaces = new Set<string>();
        for (const race of races) {
            if (!race['clubRace'] || (one && year(race) !== one)) continue;
            for (const { members } of race['results'] || []) {
                clubRaces.add(race['_id']);
                for (const { _id, firstname, lastname, username } of members || []) {
                    if (!byMember.has(_id)) byMember.set(_id, { member: { _id, firstname, lastname, username }, races: new Set() });
                    byMember.get(_id)!.races.add(race['_id']);
                }
            }
        }
        const members = [...byMember.values()].map(({ member, races }) => ({ member, races: races.size }))
            .sort((a, b) => b.races - a.races || (a.member['lastname'] || '').localeCompare(b.member['lastname'] || ''));
        return { clubRaces: clubRaces.size, runners: members.length, members: members.slice(0, 10) };
    }

    // The race counts of a result's runners, or null when this browser has
    // nothing to work them out from
    async memberCounts(result: Row): Promise<unknown[] | null> {
        try {
            const { races, seriesOfRace } = await this.context();
            const found = seriesOfRace.get(result['race']?._id);
            const series = found && found.editions.length >= MIN_PUBLIC_EDITIONS ? {
                _id: found._id, name: found.name,
                raceIds: new Set(found.editions.map(({ raceId }) => raceId)),
                offDistance: new Set(found.editions.filter(({ offDistance }) => offDistance).map(({ raceId }) => raceId))
            } : null;
            return (result['members'] || []).map(({ _id, firstname, lastname, username }: Row) => {
                const history = races.flatMap(({ _id: raceId, racename, racedate, order, racetype, isMultisport, results }) => (results || [])
                    .filter((r: Row) => (r['members'] || []).some((member: Row) => member['_id'] === _id))
                    .map((r: Row) => ({ _id: r['_id'], time: r['time'], miles: r['miles'], agegrade: r['agegrade'], race: { _id: raceId, racename, racedate, order, racetype, isMultisport } })));
                const counts = memberRaceCounts.memberRaceCounts({ result, history, series });
                return counts && { member: { _id, firstname, lastname, username }, counts };
            }).filter(Boolean);
        } catch {
            return null;
        }
    }

    // The index and the race list, joined
    private async context(): Promise<Context> {
        // The race list first: without it there is no reason to fetch the index either
        const races = await this.lists.racesHere();
        if (!races?.length) throw new Error('no races here');
        const index = await this.index.get();
        if (!index) throw new Error('no index');
        return {
            index, races,
            raceById: new Map(races.map(race => [race['_id'], race])),
            seriesOfRace: new Map(index.flatMap(series => series.editions.map(({ raceId }): [string, Series] => [raceId, series])))
        };
    }

    private async here(compute: (context: Context) => unknown, url: string, params?: object): Promise<unknown> {
        try {
            return compute(await this.context());
        } catch {
            return this.requests.get(url, params);
        }
    }
}
