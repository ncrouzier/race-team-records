import correctionRequests from '../../../app/correctionRequests.js';
import { Member } from '../../shared/members';

type Person = Pick<Member, '_id' | 'firstname' | 'lastname'>;

export interface Change {
    field: string;
    label: string;
    from: unknown;
    to: unknown;
    // Changes the race, so every result in it
    raceWide: boolean;
}

// What a member suggested to fix in a result
export interface CorrectionRequest {
    _id: string;
    result: string;
    race: { _id: string; racename: string; racedate: string };
    sender: { member?: Person };
    runners?: Person[];
    changes: Change[];
    note?: string;
    status: 'open' | 'handled' | 'declined' | 'withdrawn';
    // The edits already saved for it: 'result', 'race'
    savedKinds?: Kind[];
    dismissReason?: string;
    createdAt: string;
    closedAt?: string;
    closedBy?: { username?: string };
}

export type Kind = 'result' | 'race';

interface Rules {
    changeValue(change: Change, side: 'from' | 'to'): string;
    // "Time: 15:57 → 15:47"
    describeChange(change: Change): string;
    // Which edits the changes need
    editKinds(changes: Change[]): Record<Kind, boolean>;
    // Whether "keep this request open" starts ticked
    keepOpenDefault(request: CorrectionRequest, kind: Kind): boolean;
}

// The server's own rules (app/correctionRequests.js), in the page already
export const rules: Rules = correctionRequests;
