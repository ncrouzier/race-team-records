import { Injectable, inject } from '@angular/core';
import { Notices } from '../notices';
import { Requests } from '../requests';
import { KeptData } from './kept-data';
import { StaleCache } from './stale-cache';
import { MEMBER_DATA, RACE_DATA } from './stamps';

// As the server sends them: each page says what it reads of them
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- (each list has its own kind of rows)
export type Row = Record<string, any>;

const SIXTY_DAYS = 60 * 24 * 60 * 60 * 1000;
// (the very same question as before AngularJS left: the server keeps its answer ready)
const NEWEST_FIRST = '-racedate -order racename';

// The members, the races and the volunteer jobs, as this browser keeps them.
// Shared by every page: never change anything in them.
@Injectable({ providedIn: 'root' })
export class Lists {
    private readonly requests = inject(Requests);
    private readonly notices = inject(Notices);
    private readonly kept = inject(KeptData);

    private readonly everyRace = this.races('current', () => ({ sort: NEWEST_FIRST, preload: false }));
    // (from midnight, so that it is the same question all day)
    private readonly latest = this.races('last60', () => ({
        filters: { dateFrom: new Date(Date.now() - SIXTY_DAYS).setUTCHours(0, 0, 0, 0) }, sort: NEWEST_FIRST, type: 'last60'
    }));
    private readonly jobs = this.kept.list<Row[]>({
        name: 'volunteerjobs', follows: ['volunteer-job'], store: 'volunteerjobs', key: 'all',
        fetch: () => this.requests.get('/api/volunteerjobs', { sort: '-jobDate' })
    });
    // One list per question: only the server knows how to filter, order and cut them
    private readonly memberLists = new Map<string, StaleCache<Row[]>>();
    private photos: Promise<Map<string, string>> | null = null;

    allRaces(): Promise<Row[]> { return this.everyRace.get(); }
    latestRaces(): Promise<Row[]> { return this.latest.get(); }
    volunteerJobs(): Promise<Row[]> { return this.jobs.get(); }

    members(params: object = {}): Promise<Row[]> {
        const key = JSON.stringify(params);
        let list = this.memberLists.get(key);
        if (!list) {
            list = this.kept.list<Row[]>({ name: 'members:' + key, follows: MEMBER_DATA, store: 'members', key, fetch: () => this.requests.get('/api/members', params) });
            this.memberLists.set(key, list);
        }
        return list.get();
    }

    // Every one, past ones too, without what is heavy and with the address of
    // their small photo (which changes with the photo)
    membersWithPhotos(): Promise<Row[]> { return this.members({ select: '-bio -personalBests +profileThumb' }); }

    // The small photo of a member, or null
    async photoOf(memberId: string): Promise<string | null> {
        this.photos ??= this.membersWithPhotos().then(members => new Map(members.filter(m => m['profileThumbUrl']).map(m => [m['_id'], m['profileThumbUrl']])));
        try {
            return (await this.photos).get(memberId) ?? null;
        } catch {
            this.photos = null; // (the next to ask tries again)
            return null;
        }
    }

    // Every race, if this browser has them already: they are never downloaded
    // for a page that can ask the server for less
    async racesHere(): Promise<Row[] | null> {
        const races = (await this.everyRace.cached())?.data;
        return Array.isArray(races) ? races : null;
    }

    // One race with its results, or null. fresh: not as this browser has it.
    async race(id: string, fresh = false): Promise<Row | null> {
        if (!id) return null;
        if (!fresh) {
            for (const races of [await this.racesHere(), this.latest.peek()?.data]) {
                const found = races?.find(race => String(race['_id']) === String(id));
                if (found) return found;
            }
        }
        try {
            const races = await this.requests.get<Row[]>('/api/raceinfos', { limit: 1, raceId: id });
            return races.length === 1 ? races[0] : null;
        } catch {
            this.notices.show(false, 'Error while retrieving race.');
            return null;
        }
    }

    private races(key: string, params: () => object): StaleCache<Row[]> {
        return this.kept.list<Row[]>({ name: 'races:' + key, follows: RACE_DATA, store: 'races', key, fetch: () => this.requests.get('/api/raceinfos', params()) });
    }
}
