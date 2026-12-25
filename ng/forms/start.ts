import { InjectionToken } from '@angular/core';
import { Distance, Rules } from './application-answers';

// What the server says to a form in its page (views/partials/form-start.ejs)

// A race's sign-up form (views/compRaceForm.ejs)
export interface CompFormStart {
    uniqueId: string;
    racename: string;
    // 2027-09-19, and the id of its distance; '' when the form's race has none
    racedate: string;
    racetype: string;
    // How far back the member's results are offered, in months
    months: number;
}

// An application to the team (views/applyForm.ejs)
export interface ApplicationStart {
    // Those with age grading tables, a mile or more, the shortest first
    distances: Distance[];
    rules: Rules;
}

export const START = new InjectionToken<unknown>('START');

export const readStart = (): unknown => JSON.parse(document.getElementById('start')?.textContent || 'null');
