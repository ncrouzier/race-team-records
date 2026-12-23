import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Tooltip } from '../../shared/tooltip';

interface Standard { minAgeGrade: number; minQualifying: number; minQualifyingMeters: number; minLong: number }
interface Counts { qualifyingCount: number; longQualifyingCount: number }
interface Check extends Counts {
    raceCount: number;
    minRaceCount: number;
    maxAgeGrade: number | 'N/A';
    standardRules: Standard;
    meetsRaces: boolean;
    meetsAgeGrade: boolean;
    meetsAll: boolean;
    inTransition: boolean;
    next: Counts & { firstYear: number; standardRules: Standard };
}

// The server's own rules (config/teamRequirements.js), in the page already:
// a member's stored counts (teamRequirementStats), checked
export const checkOf = (stats: object): Check => (window as unknown as { teamRequirements: { check(stats: object): Check } }).teamRequirements.check(stats);

// "2/2 at 72%+ (1 mile or longer), with one 5k or longer"
function countsText({ minAgeGrade, minQualifying, minQualifyingMeters, minLong }: Standard, { qualifyingCount, longQualifyingCount }: Counts): string {
    return qualifyingCount + '/' + minQualifying + ' at ' + minAgeGrade + '%+' + (minQualifyingMeters > 0 ? ' (1 mile or longer)' : '') +
        (minLong > 0 ? ', ' + (longQualifyingCount >= minLong ? 'with' : 'needs') + ' one 5k or longer' : '');
}

function explained(check: Check): string {
    const counts = countsText(check.standardRules, check);
    return check.raceCount + ' out of ' + check.minRaceCount + ' races ran' +
        (check.meetsAgeGrade ? ' and age grade requirement met (' + counts + ')!'
            : check.maxAgeGrade === 'N/A' ? ' but no age graded races ran.' : ' but age grade requirement NOT met: ' + counts + '.') +
        (check.inTransition ? '<br>From ' + check.next.firstYear + ': ' + countsText(check.next.standardRules, check.next) + '.' : '');
}

// How far a member is with the team's requirements (teamRequirements)
@Component({
    selector: 'team-requirements',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Tooltip],
    template: `<div class="team-requirement-bar" side="bottom" [appTooltip]="tip()"
        ><div class="requirement-progress"
            ><div class="progress-track"><div class="progress-fill {{ fill() }}" [style.width.%]="check().raceCount / check().minRaceCount * 100"></div></div
            ><div class="requirement-stats"><span class="race-count">{{ check().raceCount }}/{{ check().minRaceCount }}</span><i class="fa requirement-star {{ star() }}"></i></div
        ></div
    ></div>`
})
export class TeamRequirements {
    readonly stats = input.required<object>();

    protected readonly check = computed(() => checkOf(this.stats()));
    protected readonly tip = computed(() => ({ html: '<span>' + explained(this.check()) + '</span>' }));
    protected readonly fill = computed(() => !this.check().meetsRaces ? 'filling' : this.check().meetsAgeGrade ? 'full complete' : 'full');
    protected readonly star = computed(() => {
        const { meetsAgeGrade, maxAgeGrade } = this.check();
        if (!meetsAgeGrade) return 'fa-star-o';
        return 'fa-star ageGradedRequirementMetStar ' + (Number(maxAgeGrade) >= 90 ? 'ageworld' : Number(maxAgeGrade) >= 80 ? 'agenational' : 'ageregional');
    });
}
