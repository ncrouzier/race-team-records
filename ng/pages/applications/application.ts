// A runner's application to join the team, sent from /apply (ng/forms/application-form.ts)
export type Status = 'pending' | 'approved' | 'rejected';

export interface SentEmail {
    subject: string;
    body: string;
    sentAt?: string;
    sentByUsername?: string;
}

export interface Standard {
    minAgeGrade: number;
    minLong: number;
    longMeters: number;
}

export interface ApplicantRace {
    racename: string;
    racedate: string;
    racetype?: { name: string; meters?: number };
    timeCentiseconds?: number | null;
    agegrade?: number | null;
    resultlink?: string;
}

export type FlagField = 'teamNotified' | 'addedToGroupsIo';

export interface Application {
    _id: string;
    firstname: string;
    lastname: string;
    email: string;
    sex: string;
    dateofbirth?: string;
    status: Status;
    createdAt: string;
    reviewedAt?: string | null;
    reviewedByUsername?: string;
    reviewNotes?: string;
    member?: { firstname: string; lastname: string; username: string } | null;
    isReturningMember?: boolean;
    isClubMember?: boolean | null;
    committedToRaces?: boolean;
    motivation?: string;
    races: ApplicantRace[];
    // The one in force the day it was sent, stored with it (the server fills
    // it in for older ones)
    standard?: Standard;
    approvalEmail?: SentEmail | null;
    rejectionEmail?: SentEmail | null;
    signalEmail?: SentEmail | null;
    teamNotified?: boolean;
    teamNotifiedAt?: string;
    teamNotifiedByUsername?: string;
    addedToGroupsIo?: boolean;
    addedToGroupsIoAt?: string;
    addedToGroupsIoByUsername?: string;
    signalInvited?: boolean;
    signalInvitedAt?: string;
    signalInvitedByUsername?: string;
}

export const nameOf = ({ firstname, lastname }: Application): string => firstname + ' ' + lastname;

export const decisionEmail = ({ status, approvalEmail, rejectionEmail }: Application): SentEmail | null | undefined =>
    status === 'rejected' ? rejectionEmail : approvalEmail;

// Enough races of 5k or longer?
export function hasLongRace({ races }: Application, { longMeters, minLong }: Standard): boolean {
    return (races ?? []).filter(({ racetype }) => (racetype?.meters ?? 0) >= longMeters).length >= minLong;
}

export function ageOf({ dateofbirth }: Application, now = new Date()): number | null {
    if (!dateofbirth) return null;
    const born = new Date(dateofbirth);
    const months = (now.getUTCFullYear() - born.getUTCFullYear()) * 12 + now.getUTCMonth() - born.getUTCMonth();
    return Math.floor((months - (now.getUTCDate() < born.getUTCDate() ? 1 : 0)) / 12);
}

// 35:54 or 1:02:03, without the hundredths
export function clockText(hundredths: number | null | undefined): string {
    if (!hundredths) return '—';
    const two = (n: number) => String(n).padStart(2, '0');
    const seconds = Math.floor(hundredths / 100), hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds % 3600 / 60);
    return (hours ? hours + ':' + two(minutes) : minutes) + ':' + two(seconds % 60);
}
