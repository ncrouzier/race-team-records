import { Injectable, inject } from '@angular/core';
import { Dialogs } from '../../shared/dialogs';
import { Api } from '../../site/api';
import type { Suggestion } from './suggestion';

// What a visitor may do about a mistake in a result (app/correctionRequests.js),
// and what the form to suggest a correction starts from
export interface CorrectionStatus extends Partial<Suggestion> { role: 'can-send' | 'own-pending' | 'other-pending' | 'signed-out' | string; resultId: string }

// 'stale': the result, or the request, changed meanwhile
export type Outcome = 'sent' | 'withdrawn' | 'stale';

// Opens the form where a member suggests a correction, downloaded the first time
@Injectable({ providedIn: 'root' })
export class CorrectionForm {
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);

    async status(resultId: string): Promise<CorrectionStatus> {
        return { ...await this.api.get<CorrectionStatus>('results/' + resultId + '/correction'), resultId };
    }

    async open(status: CorrectionStatus): Promise<Outcome | undefined> {
        const { SuggestionDialog } = await import('./suggestion-dialog');
        return this.dialogs.open<Outcome, InstanceType<typeof SuggestionDialog>>(SuggestionDialog, { status }, { keepOpen: true });
    }
}
