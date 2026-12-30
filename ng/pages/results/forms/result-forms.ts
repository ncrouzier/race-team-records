import { Injectable, inject } from '@angular/core';
import resultSubmissions from '../../../../app/resultSubmissions.js';
import { Dialogs } from '../../../shared/dialogs';
import { recall } from '../../../shared/kept';
import { Api } from '../../../site/api';
import { SITE } from '../../../site/site';
import type { FullRace } from './race-dialog';
import type { SavedResult } from './result-dialog';
import type { OpenRequest, OpenSubmission } from './shown-above';
import { ResultDraft, StoredResult, clockOf, editing, likeAnother, nextOne } from './values';

// The rules for the form (app/resultSubmissions.js)
interface FormValues { race: ResultDraft['race'] & { racedate: Date }; ranking: ResultDraft['ranking']; resultlink?: string; comments?: string; miles?: number; meters?: number }
const submitted = ({ submission, race }: OpenSubmission) =>
    (resultSubmissions as { formValues(submission: object, race: object | null): FormValues }).formValues(submission, race);

// Opens the forms to add or edit a result, or edit a race, from any page. Each
// is downloaded when first opened: only admins ever are. They give back what
// was saved, or undefined when cancelled.
@Injectable({ providedIn: 'root' })
export class ResultForms {
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly site = inject(SITE);

    async editResult(id: string, request: OpenRequest | null = null): Promise<SavedResult | undefined> {
        const result = await this.fetch<StoredResult>('results/' + id, 'Error while retrieving result.');
        return result && this.openResult({ from: editing(result), edit: true, request });
    }

    // A new one of any race, or of the same race as another. added is called for
    // each one: "Save and add another" keeps the form open
    async addResults(likeId: string | null, added: (saved: SavedResult) => void): Promise<void> {
        const like = likeId ? await this.fetch<StoredResult>('results/' + likeId, 'Error while retrieving result.') : null;
        if (like === undefined) return;
        const last = await this.openResult({ from: like ? likeAnother(like) : nextOne({ recall }), added });
        if (last) added(last);
    }

    // The one a runner submitted
    addSubmitted(submission: OpenSubmission): Promise<SavedResult | undefined> {
        const { race, ...values } = submitted(submission);
        const from: ResultDraft = {
            ...values, race: { ...race, racedate: race.racedate.toISOString(), location: { country: race.location?.country || 'USA', state: race.location?.state } },
            members: [null], time: clockOf(submission.submission.time || 0), legs: null, isRecordEligible: true, customOptions: []
        };
        return this.openResult({ from, submission });
    }

    async editRace(id: string, request: OpenRequest | null = null): Promise<{ _id: string } | undefined> {
        const race = await this.fetch<FullRace>('races/' + id, 'Error while retrieving race.');
        if (!race) return;
        const { RaceDialog } = await import('./race-dialog');
        return this.dialogs.open<{ _id: string }, InstanceType<typeof RaceDialog>>(RaceDialog, { from: race, request }, { className: 'race-edit-modal-class', keepOpen: true });
    }

    private async openResult(inputs: object): Promise<SavedResult | undefined> {
        const { ResultDialog } = await import('./result-dialog');
        return this.dialogs.open<SavedResult, InstanceType<typeof ResultDialog>>(ResultDialog, { ...inputs }, { size: null, className: 'result-modal-class', keepOpen: true });
    }

    private async fetch<T>(path: string, otherwise: string): Promise<T | undefined> {
        try { return await this.api.get<T>(path); } catch { this.site.notify(false, otherwise); return undefined; }
    }
}
