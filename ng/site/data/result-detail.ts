import { Injectable, inject } from '@angular/core';
import resultStanding from '../../../app/resultStanding.js';
import { Notices } from '../notices';
import { Requests } from '../requests';
import { Lists, Row } from './lists';
import { SeriesData } from './series';

// One result with where its time stands and its runners' race counts: from the
// race list when this browser has it, with the code that the server's
// /api/results/:id/detail shares (app/resultStanding.js), else from there.
@Injectable({ providedIn: 'root' })
export class ResultDetail {
    private readonly requests = inject(Requests);
    private readonly notices = inject(Notices);
    private readonly lists = inject(Lists);
    private readonly series = inject(SeriesData);

    async of(id: string): Promise<unknown> {
        try {
            const races = await this.lists.racesHere(), detail = races && await this.here(id, races);
            if (detail) return detail;
        } catch { /* (the server knows) */ }
        if (!id) return null;
        try {
            return await this.requests.get('/api/results/' + id + '/detail');
        } catch {
            this.notices.show(false, 'Error while retrieving result details.');
            return null;
        }
    }

    private async here(id: string, races: Row[]): Promise<unknown> {
        const holds = (r: Row) => String(r['_id']) === String(id);
        const itsRace = races.find(race => (race['results'] || []).some(holds));
        if (!itsRace) return null;
        const { results, ...race } = itsRace;
        const result = { ...results.find(holds), race };

        // Every solo result with a time at this race type that can be a record
        const type = race['racetype']?._id;
        const sameDistance = races.filter(other => other['racetype'] && other['racetype']._id === type).flatMap(other => (other['results'] || [])
            .filter((r: Row) => r['isRecordEligible'] === true && r['time'] > 0 && r['members']?.length === 1)
            .map((r: Row) => ({
                _id: r['_id'], time: r['time'], miles: r['miles'], memberId: r['members'][0]._id, sex: r['members'][0].sex,
                dob: r['members'][0].dateofbirth, racedate: other['racedate'], racename: other['racename']
            })));
        const memberCounts = await this.series.memberCounts(result);
        return memberCounts && { result, memberCounts, ...resultStanding.resultStanding({ result, race, sameDistance }) };
    }
}
