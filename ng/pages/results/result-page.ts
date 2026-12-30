import { DatePipe, DecimalPipe, NgTemplateOutlet, formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import { Chart } from '../../shared/chart';
import { bikeSpeed, paceText, swimPaceText, timeText } from '../../shared/format';
import { MemberAvatar } from '../../shared/member-avatar';
import { ageAt } from '../../shared/members';
import { Ordinal } from '../../shared/ordinal';
import { Leg, Result, sportsOf } from '../../shared/result';
import { RaceIcons, ResultIcons } from '../../shared/result-icons';
import { comparable, isTimed, lengthRun, performanceText, raceDistance, resultText } from '../../shared/timed';
import { Tooltip } from '../../shared/tooltip';
import { Api } from '../../site/api';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { CorrectionForm, CorrectionStatus } from '../corrections/correction-form';
import { ResultForms } from './forms/result-forms';
import { earnedBy, namesOf } from './race';
import {
    againstBest, behindText, Detail, Equivalents, Population, barPath, distanceName, fasterThan, place, placementsOf, populationsOf, standingsOf, throughTheYears, timesTexts, versus
} from './standing';
import { timesChart } from './times-chart';

const PHOTOS = 6;

// One result: where it stands in the race, for its runner, and in the team
@Component({
    selector: 'app-result-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Chart, DatePipe, DecimalPipe, MemberAvatar, NgTemplateOutlet, Ordinal, RaceIcons, ResultIcons, SiteLink, Tooltip],
    templateUrl: './result-page.html',
    styleUrl: './result-page.scss'
})
export class ResultPage {
    private readonly site = inject(SITE);
    private readonly forms = inject(ResultForms);
    private readonly api = inject(Api);
    private readonly corrections = inject(CorrectionForm);
    private readonly user = inject(USER);
    private readonly id = this.site.param('resultId')!;

    protected readonly loading = signal(true);
    protected readonly detail = signal<Detail | null>(null);
    protected readonly equivalents = signal<Equivalents | null>(null);
    protected readonly correction = signal<CorrectionStatus | null>(null);
    protected readonly admin = computed(() => this.user()?.role === 'admin');

    protected readonly result = computed(() => this.detail()?.result ?? null);
    protected readonly photos = computed(() => this.result()!.members.slice(0, PHOTOS));
    protected readonly morePhotos = computed(() => this.result()!.members.length - PHOTOS);
    protected readonly sports = computed(() => sportsOf(this.result()!.race, this.result()!.legs));
    protected readonly pace = computed(() => paceOf(this.result()!));
    protected readonly counts = computed(() => this.detail()?.memberCounts ?? []);
    protected readonly earned = computed(() => earnedBy(this.result()?.achievements));
    protected readonly placements = computed(() => placementsOf(this.result()!));
    protected readonly stats = computed(() => this.detail()?.stats ?? null);
    protected readonly standings = computed(() => this.stats() ? standingsOf(this.result()!, this.stats()!) : []);
    protected readonly legs = computed(() => [...this.result()!.legs ?? []].sort((a: Leg, b: Leg) => (a.order ?? 0) - (b.order ?? 0)));

    protected readonly years = computed(() => throughTheYears(this.counts()));
    protected readonly openYears = signal<ReadonlySet<number>>(new Set());

    // Whose times the chart has
    protected readonly populations = computed(() => this.detail() ? populationsOf(this.detail()!) : []);
    protected readonly population = linkedSignal<Population>(() => {
        const { distributions, defaultDistribution } = this.detail() ?? {};
        return defaultDistribution && distributions?.[defaultDistribution] ? defaultDistribution : 'all';
    });
    protected readonly times = computed(() => this.detail()?.distributions?.[this.population()] ?? null);
    protected readonly texts = computed(() => timesTexts(this.detail()!, this.population()));
    protected readonly chart = computed(() => this.times() && timesChart(this.times()!, this.texts().axis, bar => this.openBar(bar)));

    protected readonly timed = computed(() => isTimed(this.result()?.race.racetype));
    protected readonly paced = computed(() => !this.result()!.race.isMultisport && !(this.timed() && !this.result()!.miles));
    protected readonly timeText = timeText;
    protected readonly resultText = resultText;
    protected readonly performanceText = performanceText;
    protected readonly raceDistance = raceDistance;
    protected readonly behindText = behindText;
    protected readonly againstBest = againstBest;
    protected readonly comparable = comparable;
    protected readonly namesOf = namesOf;
    protected readonly ageAt = ageAt;
    protected readonly place = place;
    protected readonly fasterThan = fasterThan;
    protected readonly distanceName = distanceName;
    protected readonly versus = versus;

    constructor() {
        void this.load();
        // Once both are known, and again after a log in or out
        const username = computed(() => this.user()?.username), known = computed(() => this.result()?._id);
        effect(() => {
            this.correction.set(null);
            if (username() && known()) untracked(() => void this.loadCorrection());
        });
    }

    protected surfaceClass({ race: { racetype: { surface } } }: Result): string { return surface ? 'surface-' + surface.toLowerCase().replace(/\s+/g, '-') : ''; }
    protected gradeClass(agegrade: number): string { return agegrade >= 90 ? 'ageworld' : agegrade >= 80 ? 'agenational' : agegrade >= 70 ? 'ageregional' : ''; }
    protected raceBefore({ racename, racedate }: { racename: string; racedate: string }): string {
        return 'Previous race: ' + racename + ', ' + formatDate(racedate, 'longDate', 'en-US', 'UTC');
    }
    protected bestTip({ racename, racedate }: { racename: string; racedate: string }): string { return racename + ', ' + formatDate(racedate, 'MMM y', 'en-US', 'UTC'); }
    protected isThisDistance(distance: string): boolean {
        const { name, surface } = this.result()!.race.racetype;
        return surface === 'road' && distance === (name || '').toLowerCase();
    }
    protected toggleYear(event: Event, year: number): void {
        event.preventDefault();
        this.openYears.update(open => {
            const years = new Set(open);
            if (!years.delete(year)) years.add(year);
            return years;
        });
    }

    protected back(): void { this.site.go('/results'); }

    // A save can change every figure here
    protected async edit(): Promise<void> { if (await this.forms.editResult(this.id)) await this.load(); }

    // Of the result as it is now, not as it was when the page opened
    protected async suggest(event: Event): Promise<void> {
        event.preventDefault();
        await this.loadCorrection();
        const status = this.correction();
        if (status?.role !== 'can-send' && status?.role !== 'own-pending') return;
        this.site.track('correction_form_open', { pending: status.role === 'own-pending' });
        // Stale: an admin or a teammate got there first, so all of it may have changed
        if (await this.corrections.open(status) === 'stale') await this.load();
        await this.loadCorrection();
    }

    private async loadCorrection(): Promise<void> {
        try {
            this.correction.set(await this.corrections.status(this.id));
        } catch {
            this.correction.set(null);
        }
    }

    private openBar(bar: number): void {
        const detail = this.detail()!;
        this.site.track('select_content', { content_type: 'time_distribution_bar', item_id: (detail.result.race.racetype.name || '').toLowerCase() });
        this.site.go(barPath(detail, this.population(), this.times()!, bar));
    }

    private async load(): Promise<void> {
        const detail = await this.site.resultDetail(this.id) as Detail | null;
        this.loading.set(false);
        this.detail.set(detail?.result ? detail : null);
        this.equivalents.set(null);
        if (!detail?.result) return;
        const { members, race, agegrade } = detail.result;
        this.site.setTitle(namesOf(members) + ' – ' + race.racename + ' (' + new Date(race.racedate).getUTCFullYear() + ')');
        if (!(agegrade! > 0) || members.length !== 1) return;
        try {
            this.equivalents.set(await this.api.get<Equivalents | null>('results/' + this.id + '/equivalents'));
        } catch (error) {
            this.site.reportError(error);
        }
    }
}

function paceOf(result: Result): { value: string | number; unit: string } {
    const { time, race: { racetype } } = result, { name, miles, meters } = racetype;
    if (name === 'Swim') return { value: swimPaceText(time, meters), unit: '/100m' };
    if (name === 'Cycling') return { value: bikeSpeed(time, miles), unit: 'mph' };
    return { value: paceText(time, lengthRun(result, racetype)), unit: 'min/mi' };
}
