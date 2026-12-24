import resultSubmissions from '../../../app/resultSubmissions.js';
import { Member } from '../../shared/members';

interface Place { country?: string; state?: string }

// A race already on the site that day
export interface SameDayRace {
    _id: string;
    racename: string;
    distanceName?: string;
    racetype?: { name: string };
    location?: Place;
}

// A result a runner reported on /submit-result
export interface ResultSubmission {
    _id: string;
    // The member, or the name typed by someone not on the list
    member?: Pick<Member, '_id' | 'firstname' | 'lastname'> | null;
    runnerName?: string;
    racename: string;
    racedate: string;
    location?: Place;
    // When it was picked from the site's races
    race?: { _id?: string } | null;
    racetype?: { _id?: string } | null;
    // As the runner wrote it, when it is none of the race types
    distanceText?: string;
    time: number;
    splits?: string;
    ranking?: Record<string, number | null>;
    resultlink?: string;
    photoLink?: string;
    comments?: string;
    // For the Ins & Outs newsletter
    highlight?: string;
    status: 'pending' | 'added' | 'already' | 'dismissed';
    dismissReason?: string;
    // The result it became
    result?: string;
    createdAt: string;
    closedAt?: string;
    closedBy?: { username?: string };
    // What the result form will warn about (app/resultChecks.js)
    checks?: { level: string; message: string }[];
    // What the site already has that day, of that member's and of anyone's
    existingResults?: { _id: string; racename: string; distance?: string; time: number }[];
    sameDayRaces?: SameDayRace[];
}

interface Rules {
    PLACES: { rank: string; label: string }[];
    runnerName(submission: ResultSubmission): string;
    // "10k (road)", or the runner's words
    distanceLabel(submission: ResultSubmission): string;
    // "35:54", from hundredths
    formatTime(time: number): string;
    // "3 / 125"
    placeText(ranking: ResultSubmission['ranking'], rank: string): string;
}

// The server's own rules (app/resultSubmissions.js), in the page already
export const rules: Rules = resultSubmissions;
