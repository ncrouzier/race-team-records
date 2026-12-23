import { Race } from '../../shared/race-select';

// A volunteer job a member reported on /submit-volunteer
export interface Submission {
    _id: string;
    // The member, or the name typed by someone not on the list
    member?: { _id?: string; firstname: string; lastname: string } | null;
    runnerName?: string;
    race?: Race | null;
    eventName: string;
    jobDate: string;
    description: string;
    status: 'pending' | 'added' | 'already' | 'dismissed';
    dismissReason?: string;
    createdAt: string;
    closedAt?: string;
    closedBy?: { username?: string };
    // What the site already has for that member that day
    existingJobs?: { eventName: string; description: string }[];
}

export function volunteerOf({ member, runnerName }: Submission): string {
    return member?._id ? ((member.firstname || '') + ' ' + (member.lastname || '')).trim() : runnerName || '';
}
